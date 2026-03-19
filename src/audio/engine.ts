export type ScaleType = 'major' | 'minor' | 'lydian' | 'mixolydian';
export type Waveform = 'sine' | 'triangle' | 'sawtooth' | 'square';
export type LfoWaveform = 'sine' | 'triangle' | 'sawtooth' | 'square';

export interface LayerParams {
  waveform: Waveform;
  level: number;
  pan: number;
  octaveOffset: number;
  detune: number;
  filterCutoff: number;
  filterResonance: number;
  attack: number;
  release: number;
  mute: boolean;
  solo: boolean;
  driftRate: number;
  driftAmount: number;
}

export interface ModulationParams {
  lfoWaveform: LfoWaveform;
  lfoRate: number;
  lfoDepth: number;
  lfoToFilter: number;
  lfoToPan: number;
  lfoToPitch: number;
  lfoToAmp: number;
  movementRate: number;
  movementAmount: number;
}

export interface DelayParams {
  time: number;
  feedback: number;
  mix: number;
  width: number;
}

export interface ReverbParams {
  size: number;
  decay: number;
  damping: number;
  preDelay: number;
  mix: number;
  shimmerAmount: number;
  shimmerTone: number;
}

export interface MasterParams {
  highpass: number;
  lowpass: number;
  tilt: number;
  stereoWidth: number;
  masterVolume: number;
}

export interface DroneParams {
  rootNote: string;
  scale: ScaleType;
  density: number;
  layers: LayerParams[];
  modulation: ModulationParams;
  delay: DelayParams;
  reverb: ReverbParams;
  master: MasterParams;
}

interface LayerState {
  output: GainNode;
  amp: GainNode;
  pan: StereoPannerNode;
  filter: BiquadFilterNode;
  osc: OscillatorNode;
  oscGain: GainNode;
  shimmerOsc: OscillatorNode;
  shimmerGain: GainNode;
  driftValue: number;
  driftTarget: number;
  driftHoldUntil: number;
  movementValue: number;
}

const NOTE_TO_SEMITONE: Record<string, number> = {
  C: 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  F: 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11,
};

const SCALES: Record<ScaleType, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
};

const WORSHIP_SAFE_DEGREES = [0, 2, 4, 7, 9, 11];
const EPS = 0.0001;

export class DroneEngine {
  private context: AudioContext | null = null;
  private params: DroneParams | null = null;

  private inputBus: GainNode | null = null;
  private dryBus: GainNode | null = null;
  private delaySend: GainNode | null = null;
  private delayWet: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private reverbWet: GainNode | null = null;
  private shimmerToneFilter: BiquadFilterNode | null = null;

  private delayL: DelayNode | null = null;
  private delayR: DelayNode | null = null;
  private delayFeedbackLL: GainNode | null = null;
  private delayFeedbackRR: GainNode | null = null;
  private delayFeedbackLR: GainNode | null = null;
  private delayFeedbackRL: GainNode | null = null;

  private preDelay: DelayNode | null = null;
  private convolver: ConvolverNode | null = null;

  private hp: BiquadFilterNode | null = null;
  private lp: BiquadFilterNode | null = null;
  private tiltLow: BiquadFilterNode | null = null;
  private tiltHigh: BiquadFilterNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;

  private widthSplit: ChannelSplitterNode | null = null;
  private widthMerge: ChannelMergerNode | null = null;
  private midGain: GainNode | null = null;
  private sideGain: GainNode | null = null;

  private layers: LayerState[] = [];
  private modInterval: number | null = null;
  private lfoPhase = 0;
  private movementGlobal = 0;
  private isActive = false;

  async start(params: DroneParams): Promise<void> {
    this.params = params;

    if (!this.context) {
      this.context = new AudioContext();
      this.buildGraph(this.context);
      this.buildLayers(params.layers.length);
    }

    if (this.context.state !== 'running') {
      await this.context.resume();
    }

    this.isActive = true;
    this.setParams(params);
    this.startModulationLoop();
  }

  stop(): void {
    this.isActive = false;
    this.stopModulationLoop();
    if (!this.context) return;

    const now = this.context.currentTime;
    this.layers.forEach((layer, i) => {
      const release = this.params?.layers[i]?.release ?? 1.5;
      layer.amp.gain.cancelScheduledValues(now);
      layer.amp.gain.setTargetAtTime(EPS, now, Math.max(0.05, release * 0.4));
    });
  }

  isRunning(): boolean {
    return this.isActive;
  }

  setParams(params: DroneParams): void {
    this.params = params;
    if (!this.context || !this.masterGain) return;

    if (params.layers.length !== this.layers.length) {
      this.rebuildAllLayers(params.layers.length);
    }

    const t = this.context.currentTime;

    this.applyLayerBaseState(t);
    this.applyDelayParams(t);
    this.applyReverbParams(t);
    this.applyMasterParams(t);

    if (this.modInterval === null && this.isActive) {
      this.startModulationLoop();
    }
  }

  private buildGraph(ctx: AudioContext) {
    this.inputBus = ctx.createGain();
    this.dryBus = ctx.createGain();
    this.delaySend = ctx.createGain();
    this.delayWet = ctx.createGain();
    this.reverbSend = ctx.createGain();
    this.reverbWet = ctx.createGain();

    this.delayL = ctx.createDelay(2.5);
    this.delayR = ctx.createDelay(2.5);
    this.delayFeedbackLL = ctx.createGain();
    this.delayFeedbackRR = ctx.createGain();
    this.delayFeedbackLR = ctx.createGain();
    this.delayFeedbackRL = ctx.createGain();

    const delaySplitter = ctx.createChannelSplitter(2);
    const delayMerger = ctx.createChannelMerger(2);

    this.preDelay = ctx.createDelay(0.4);
    this.convolver = ctx.createConvolver();
    this.shimmerToneFilter = ctx.createBiquadFilter();

    this.hp = ctx.createBiquadFilter();
    this.lp = ctx.createBiquadFilter();
    this.tiltLow = ctx.createBiquadFilter();
    this.tiltHigh = ctx.createBiquadFilter();
    this.limiter = ctx.createDynamicsCompressor();
    this.masterGain = ctx.createGain();

    this.widthSplit = ctx.createChannelSplitter(2);
    this.widthMerge = ctx.createChannelMerger(2);
    this.midGain = ctx.createGain();
    this.sideGain = ctx.createGain();

    this.hp.type = 'highpass';
    this.lp.type = 'lowpass';
    this.tiltLow.type = 'lowshelf';
    this.tiltLow.frequency.value = 220;
    this.tiltHigh.type = 'highshelf';
    this.tiltHigh.frequency.value = 3200;

    this.shimmerToneFilter.type = 'highshelf';
    this.shimmerToneFilter.frequency.value = 4200;

    this.limiter.threshold.value = -9;
    this.limiter.knee.value = 10;
    this.limiter.ratio.value = 10;
    this.limiter.attack.value = 0.003;
    this.limiter.release.value = 0.28;

    this.inputBus.connect(this.dryBus);
    this.inputBus.connect(this.delaySend);
    this.inputBus.connect(this.reverbSend);

    this.delaySend.connect(delaySplitter);
    delaySplitter.connect(this.delayL, 0);
    delaySplitter.connect(this.delayR, 1);

    this.delayL.connect(this.delayFeedbackLL);
    this.delayFeedbackLL.connect(this.delayL);
    this.delayR.connect(this.delayFeedbackRR);
    this.delayFeedbackRR.connect(this.delayR);
    this.delayL.connect(this.delayFeedbackLR);
    this.delayFeedbackLR.connect(this.delayR);
    this.delayR.connect(this.delayFeedbackRL);
    this.delayFeedbackRL.connect(this.delayL);

    this.delayL.connect(delayMerger, 0, 0);
    this.delayR.connect(delayMerger, 0, 1);
    delayMerger.connect(this.delayWet);

    this.reverbSend.connect(this.shimmerToneFilter);
    this.shimmerToneFilter.connect(this.preDelay);
    this.preDelay.connect(this.convolver);
    this.convolver.connect(this.reverbWet);

    const fxSum = ctx.createGain();
    this.dryBus.connect(fxSum);
    this.delayWet.connect(fxSum);
    this.reverbWet.connect(fxSum);

    fxSum.connect(this.widthSplit);
    this.widthSplit.connect(this.midGain, 0);
    this.widthSplit.connect(this.midGain, 1);

    const sideL = ctx.createGain();
    const sideR = ctx.createGain();
    sideL.gain.value = 1;
    sideR.gain.value = -1;

    this.widthSplit.connect(sideL, 0);
    this.widthSplit.connect(sideR, 1);
    sideL.connect(this.sideGain);
    sideR.connect(this.sideGain);

    this.midGain.connect(this.widthMerge, 0, 0);
    this.midGain.connect(this.widthMerge, 0, 1);
    this.sideGain.connect(this.widthMerge, 0, 0);

    const sideInvert = ctx.createGain();
    sideInvert.gain.value = -1;
    this.sideGain.connect(sideInvert);
    sideInvert.connect(this.widthMerge, 0, 1);

    this.widthMerge.connect(this.hp);
    this.hp.connect(this.lp);
    this.lp.connect(this.tiltLow);
    this.tiltLow.connect(this.tiltHigh);
    this.tiltHigh.connect(this.limiter);
    this.limiter.connect(this.masterGain);
    this.masterGain.connect(ctx.destination);

    this.convolver.buffer = this.createImpulseResponse(ctx, 3.6, 2.3, 0.4);
  }

  private buildLayers(count: number) {
    if (!this.context || !this.inputBus) return;

    this.layers = Array.from({ length: count }, () => this.createLayer());
  }

  private rebuildAllLayers(count: number) {
    if (!this.context) return;
    const now = this.context.currentTime;

    this.layers.forEach((layer) => {
      try {
        layer.osc.stop(now + 0.02);
      } catch {
        // already stopped
      }
      try {
        layer.shimmerOsc.stop(now + 0.02);
      } catch {
        // already stopped
      }
      layer.output.disconnect();
    });

    this.buildLayers(count);
  }

  private createLayer(): LayerState {
    if (!this.context || !this.inputBus) {
      throw new Error('Audio graph not initialized');
    }

    const ctx = this.context;
    const output = ctx.createGain();
    const amp = ctx.createGain();
    const pan = ctx.createStereoPanner();
    const filter = ctx.createBiquadFilter();
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    const shimmerOsc = ctx.createOscillator();
    const shimmerGain = ctx.createGain();

    filter.type = 'lowpass';
    filter.Q.value = 0.6;
    amp.gain.value = EPS;
    oscGain.gain.value = 1;
    shimmerGain.gain.value = EPS;

    osc.connect(oscGain);
    shimmerOsc.connect(shimmerGain);
    oscGain.connect(filter);
    shimmerGain.connect(filter);
    filter.connect(pan);
    pan.connect(amp);
    amp.connect(output);
    output.connect(this.inputBus);

    const now = ctx.currentTime;
    osc.start(now);
    shimmerOsc.start(now);

    return {
      output,
      amp,
      pan,
      filter,
      osc,
      oscGain,
      shimmerOsc,
      shimmerGain,
      driftValue: 0,
      driftTarget: 0,
      driftHoldUntil: now,
      movementValue: 0,
    };
  }

  private applyLayerBaseState(time: number) {
    if (!this.params || !this.context) return;

    const hasSolo = this.params.layers.some((layer) => layer.solo);
    const p = this.params;
    const baseFreqs = this.getLayerFrequencies();

    this.layers.forEach((layer, i) => {
      const cfg = p.layers[i];
      if (!cfg) return;

      if (layer.osc.type !== cfg.waveform) {
        layer.osc.type = cfg.waveform;
      }

      layer.filter.frequency.setTargetAtTime(cfg.filterCutoff, time, 0.06);
      layer.filter.Q.setTargetAtTime(Math.max(0.1, cfg.filterResonance), time, 0.06);

      const audible = !cfg.mute && (!hasSolo || cfg.solo);
      const target = audible ? Math.max(EPS, cfg.level * (0.28 + p.density * 0.72)) : EPS;
      const attack = Math.max(0.02, cfg.attack);

      layer.amp.gain.cancelScheduledValues(time);
      layer.amp.gain.setTargetAtTime(target, time, attack * 0.4);

      layer.pan.pan.setTargetAtTime(cfg.pan, time, 0.08);

      const freq = baseFreqs[i] ?? 110;
      layer.osc.frequency.setTargetAtTime(freq, time, 0.06);
      layer.shimmerOsc.frequency.setTargetAtTime(freq * 2, time, 0.08);
      layer.osc.detune.setTargetAtTime(cfg.detune, time, 0.1);

      layer.shimmerGain.gain.setTargetAtTime(
        p.reverb.shimmerAmount * cfg.level * 0.28,
        time,
        0.1,
      );
    });
  }

  private getLayerFrequencies(): number[] {
    if (!this.params) return [];

    const semitone = NOTE_TO_SEMITONE[this.params.rootNote] ?? 0;
    const scale = SCALES[this.params.scale];

    return this.params.layers.map((layer, i) => {
      const degree = WORSHIP_SAFE_DEGREES[i % WORSHIP_SAFE_DEGREES.length];
      const scaleSemitone = scale[degree % scale.length];
      const midi = 57 + semitone + scaleSemitone + layer.octaveOffset * 12;
      return 440 * 2 ** ((midi - 69) / 12);
    });
  }

  private applyDelayParams(time: number) {
    if (!this.params || !this.delayL || !this.delayR || !this.delayWet) return;

    const { delay } = this.params;
    const base = Math.max(0.02, delay.time);
    const spread = delay.width * 0.12;
    this.delayL.delayTime.setTargetAtTime(Math.max(0.02, base - spread), time, 0.06);
    this.delayR.delayTime.setTargetAtTime(Math.max(0.02, base + spread), time, 0.06);

    const feedback = Math.min(0.95, Math.max(0, delay.feedback));
    const cross = feedback * delay.width;
    const direct = feedback * (1 - 0.55 * delay.width);

    this.delayFeedbackLL?.gain.setTargetAtTime(direct, time, 0.06);
    this.delayFeedbackRR?.gain.setTargetAtTime(direct, time, 0.06);
    this.delayFeedbackLR?.gain.setTargetAtTime(cross, time, 0.06);
    this.delayFeedbackRL?.gain.setTargetAtTime(cross, time, 0.06);

    this.delayWet.gain.setTargetAtTime(delay.mix, time, 0.08);
  }

  private applyReverbParams(time: number) {
    if (!this.params || !this.context || !this.reverbWet || !this.convolver || !this.preDelay || !this.shimmerToneFilter) {
      return;
    }

    const { reverb } = this.params;

    this.reverbWet.gain.setTargetAtTime(reverb.mix, time, 0.08);
    this.preDelay.delayTime.setTargetAtTime(reverb.preDelay, time, 0.08);
    this.shimmerToneFilter.gain.setTargetAtTime(-8 + reverb.shimmerTone * 16, time, 0.1);

    const shouldRefresh =
      Math.random() < 0.12 ||
      Math.abs((this.convolver.buffer?.duration ?? 0) - (2 + reverb.size * 6)) > 0.6;

    if (shouldRefresh) {
      this.convolver.buffer = this.createImpulseResponse(
        this.context,
        2 + reverb.size * 6,
        1.4 + reverb.decay * 4,
        reverb.damping,
      );
    }
  }

  private applyMasterParams(time: number) {
    if (!this.params || !this.hp || !this.lp || !this.tiltLow || !this.tiltHigh || !this.midGain || !this.sideGain || !this.masterGain) {
      return;
    }

    const m = this.params.master;
    this.hp.frequency.setTargetAtTime(m.highpass, time, 0.06);
    this.lp.frequency.setTargetAtTime(m.lowpass, time, 0.06);
    this.tiltLow.gain.setTargetAtTime(-m.tilt * 8, time, 0.08);
    this.tiltHigh.gain.setTargetAtTime(m.tilt * 8, time, 0.08);

    this.midGain.gain.setTargetAtTime(0.5, time, 0.08);
    this.sideGain.gain.setTargetAtTime(0.5 * (0.3 + m.stereoWidth * 1.4), time, 0.08);

    this.masterGain.gain.setTargetAtTime(m.masterVolume, time, 0.08);
  }

  private startModulationLoop() {
    if (!this.context || this.modInterval !== null) return;

    this.modInterval = window.setInterval(() => {
      if (!this.context || !this.params || !this.isActive) return;
      const now = this.context.currentTime;
      const mod = this.params.modulation;

      this.lfoPhase = (this.lfoPhase + (mod.lfoRate * Math.PI * 2) / 20) % (Math.PI * 2);
      const lfo = this.sampleLfo(mod.lfoWaveform, this.lfoPhase) * mod.lfoDepth;

      this.movementGlobal += (Math.random() * 2 - 1) * mod.movementRate * 0.01;
      this.movementGlobal = Math.max(-1, Math.min(1, this.movementGlobal * 0.998));

      const currentParams = this.params;
      const hasSolo = currentParams.layers.some((layer) => layer.solo);

      this.layers.forEach((layer, i) => {
        const cfg = currentParams.layers[i];
        if (!cfg) return;

        if (now > layer.driftHoldUntil) {
          layer.driftTarget = (Math.random() * 2 - 1) * cfg.driftAmount * 20;
          layer.driftHoldUntil = now + Math.max(0.1, 1 / Math.max(0.01, cfg.driftRate));
        }

        layer.driftValue += (layer.driftTarget - layer.driftValue) * 0.06;
        layer.movementValue += (Math.random() * 2 - 1) * mod.movementRate * 0.008;
        layer.movementValue = Math.max(-1, Math.min(1, layer.movementValue * 0.996));

        const audible = !cfg.mute && (!hasSolo || cfg.solo);
        const ampBase = audible ? Math.max(EPS, cfg.level * (0.28 + currentParams.density * 0.72)) : EPS;
        const trem = 1 + lfo * mod.lfoToAmp * 0.5;
        layer.amp.gain.setTargetAtTime(Math.max(EPS, ampBase * trem), now, 0.08);

        layer.pan.pan.setTargetAtTime(
          Math.max(-1, Math.min(1, cfg.pan + lfo * mod.lfoToPan * 0.45)),
          now,
          0.08,
        );

        const movement = (this.movementGlobal + layer.movementValue) * mod.movementAmount;
        const filterOffset = lfo * mod.lfoToFilter * 2200 + movement * 1400;
        layer.filter.frequency.setTargetAtTime(
          Math.max(120, Math.min(12000, cfg.filterCutoff + filterOffset)),
          now,
          0.1,
        );

        const pitchLfo = lfo * mod.lfoToPitch * 12;
        layer.osc.detune.setTargetAtTime(cfg.detune + layer.driftValue + pitchLfo, now, 0.1);
        layer.shimmerOsc.detune.setTargetAtTime(cfg.detune + layer.driftValue + pitchLfo * 0.8, now, 0.1);
      });
    }, 50);
  }

  private stopModulationLoop() {
    if (this.modInterval !== null) {
      window.clearInterval(this.modInterval);
      this.modInterval = null;
    }
  }

  private sampleLfo(shape: LfoWaveform, phase: number): number {
    switch (shape) {
      case 'triangle': {
        const wrapped = (phase / (Math.PI * 2)) % 1;
        return 1 - 4 * Math.abs(Math.round(wrapped - 0.25) - (wrapped - 0.25));
      }
      case 'sawtooth':
        return ((phase / (Math.PI * 2)) % 1) * 2 - 1;
      case 'square':
        return phase < Math.PI ? 1 : -1;
      case 'sine':
      default:
        return Math.sin(phase);
    }
  }

  private createImpulseResponse(
    ctx: AudioContext,
    seconds: number,
    decay: number,
    damping: number,
  ): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);

    for (let channel = 0; channel < impulse.numberOfChannels; channel += 1) {
      const data = impulse.getChannelData(channel);
      for (let i = 0; i < length; i += 1) {
        const t = i / length;
        const highDamp = 1 - damping * t;
        data[i] = (Math.random() * 2 - 1) * (1 - t) ** decay * Math.max(0, highDamp);
      }
    }

    return impulse;
  }
}
