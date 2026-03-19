export type ScaleType = 'major' | 'minor' | 'lydian' | 'mixolydian';

export interface DroneParams {
  rootNote: string;
  scale: ScaleType;
  density: number;
  shimmerAmount: number;
  drift: number;
  filterCutoff: number;
  reverbMix: number;
  masterVolume: number;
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

const WORSHIP_SAFE_DEGREES = [0, 2, 4, 7, 9];

const BASE_OSC_LEVELS = {
  sine: 0.6,
  triangle: 0.3,
  sawtooth: 0.14,
};

interface ActiveVoice {
  stop: (when: number) => void;
}

interface OscillatorStack {
  output: GainNode;
  oscillators: OscillatorNode[];
}

export class DroneEngine {
  private context: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dryBus: GainNode | null = null;
  private wetBus: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private convolver: ConvolverNode | null = null;
  private voices: ActiveVoice[] = [];
  private schedulerId: number | null = null;
  private params: DroneParams | null = null;

  async start(params: DroneParams): Promise<void> {
    this.params = params;

    if (!this.context) {
      this.context = new AudioContext();
      this.buildGraph(this.context);
    }

    if (this.context.state !== 'running') {
      await this.context.resume();
    }

    this.updateParams(params);
    this.stopScheduler();
    this.flushVoices(0.2);
    this.startScheduler();
  }

  stop(): void {
    this.stopScheduler();
    this.flushVoices(3.2);
  }

  setParams(params: DroneParams): void {
    this.params = params;
    if (!this.context) return;
    this.updateParams(params);
  }

  isRunning(): boolean {
    return Boolean(this.schedulerId);
  }

  private buildGraph(ctx: AudioContext) {
    this.masterGain = ctx.createGain();
    this.dryBus = ctx.createGain();
    this.wetBus = ctx.createGain();
    this.filter = ctx.createBiquadFilter();
    this.convolver = ctx.createConvolver();

    this.filter.type = 'lowpass';
    this.filter.Q.value = 0.5;

    this.convolver.buffer = this.createImpulseResponse(ctx, 4.2, 2.2);

    this.dryBus.connect(this.filter);
    this.filter.connect(this.masterGain);

    this.wetBus.connect(this.convolver);
    this.convolver.connect(this.masterGain);

    this.masterGain.connect(ctx.destination);
  }

  private updateParams(params: DroneParams) {
    if (!this.context || !this.masterGain || !this.dryBus || !this.wetBus || !this.filter) return;
    const t = this.context.currentTime;

    this.masterGain.gain.setTargetAtTime(params.masterVolume, t, 0.08);
    this.filter.frequency.setTargetAtTime(params.filterCutoff, t, 0.08);

    const wet = Math.min(1, Math.max(0, params.reverbMix));
    this.wetBus.gain.setTargetAtTime(wet * 0.9, t, 0.08);
    this.dryBus.gain.setTargetAtTime(1 - wet * 0.55, t, 0.08);
  }

  private startScheduler() {
    if (!this.context || !this.params || !this.dryBus || !this.wetBus) return;

    const spawnVoices = () => {
      if (!this.context || !this.params) return;
      const p = this.params;
      const numVoices = Math.max(2, Math.round(2 + p.density * 5));
      const now = this.context.currentTime;

      for (let i = 0; i < numVoices; i += 1) {
        const timeJitter = Math.random() * 2.4;
        const voice = this.createVoice(now + timeJitter, p, i);
        this.voices.push(voice);
      }
    };

    spawnVoices();

    this.schedulerId = window.setInterval(() => {
      spawnVoices();
      this.voices = this.voices.slice(-80);
    }, 4200);
  }

  private stopScheduler() {
    if (this.schedulerId) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
  }

  private flushVoices(releaseSec: number) {
    if (!this.context) return;
    const stopAt = this.context.currentTime + releaseSec;
    this.voices.forEach((voice) => voice.stop(stopAt));
    this.voices = [];
  }

  private createVoice(startTime: number, params: DroneParams, voiceIndex: number): ActiveVoice {
    if (!this.context || !this.dryBus || !this.wetBus) {
      return { stop: () => undefined };
    }

    const ctx = this.context;
    const semitone = NOTE_TO_SEMITONE[params.rootNote] ?? 0;
    const scale = SCALES[params.scale];
    const degree = WORSHIP_SAFE_DEGREES[voiceIndex % WORSHIP_SAFE_DEGREES.length];
    const scaleSemitone = scale[degree % scale.length];
    const octaveOffset = voiceIndex % 2 === 0 ? -12 : 0;

    const midi = 60 + semitone + scaleSemitone + octaveOffset;
    const freq = 440 * 2 ** ((midi - 69) / 12);

    const voiceGain = ctx.createGain();
    const drySend = ctx.createGain();
    const wetSend = ctx.createGain();

    drySend.gain.value = 0.9;
    wetSend.gain.value = 0.5;

    voiceGain.connect(drySend);
    voiceGain.connect(wetSend);
    drySend.connect(this.dryBus);
    wetSend.connect(this.wetBus);

    const attack = 2.8 + Math.random() * 2.8;
    const sustain = 8 + Math.random() * 7;
    const release = 6.5 + Math.random() * 5;

    const end = startTime + attack + sustain + release;
    const level = 0.06 + params.density * 0.06;

    voiceGain.gain.setValueAtTime(0.0001, startTime);
    voiceGain.gain.exponentialRampToValueAtTime(level, startTime + attack);
    voiceGain.gain.setValueAtTime(level, startTime + attack + sustain);
    voiceGain.gain.exponentialRampToValueAtTime(0.0001, end);

    const stack = this.createOscillatorStack(freq, params.shimmerAmount, params.drift, startTime, end);
    stack.output.connect(voiceGain);

    return {
      stop: (when: number) => {
        const safeWhen = Math.max(when, ctx.currentTime + 0.05);
        voiceGain.gain.cancelScheduledValues(ctx.currentTime);
        voiceGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 1.8);
        stack.oscillators.forEach((osc) => {
          try {
            osc.stop(safeWhen + 0.1);
          } catch {
            // already stopped
          }
        });
      },
    };
  }

  private createOscillatorStack(
    baseFreq: number,
    shimmerAmount: number,
    driftAmount: number,
    startTime: number,
    endTime: number,
  ): OscillatorStack {
    if (!this.context) {
      throw new Error('AudioContext is not initialized');
    }

    const ctx = this.context;
    const output = ctx.createGain();
    const oscillators: OscillatorNode[] = [];

    const addOsc = (type: OscillatorType, gainAmount: number, octave = 1) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const driftCents = (Math.random() * 2 - 1) * driftAmount * 18;

      osc.type = type;
      osc.frequency.value = baseFreq * octave;
      osc.detune.value = driftCents + (Math.random() * 2 - 1) * 4;

      g.gain.value = gainAmount;
      osc.connect(g);
      g.connect(output);

      osc.start(startTime);
      osc.stop(endTime + 0.2);
      oscillators.push(osc);
    };

    addOsc('sine', BASE_OSC_LEVELS.sine);
    addOsc('triangle', BASE_OSC_LEVELS.triangle);
    addOsc('sawtooth', BASE_OSC_LEVELS.sawtooth);

    if (shimmerAmount > 0.01) {
      addOsc('sine', shimmerAmount * 0.2, 2);
      addOsc('triangle', shimmerAmount * 0.08, 2);
    }

    return { output, oscillators };
  }

  private createImpulseResponse(ctx: AudioContext, seconds: number, decay: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);

    for (let channel = 0; channel < impulse.numberOfChannels; channel += 1) {
      const data = impulse.getChannelData(channel);
      for (let i = 0; i < length; i += 1) {
        const t = i / length;
        data[i] = (Math.random() * 2 - 1) * (1 - t) ** decay;
      }
    }

    return impulse;
  }
}
