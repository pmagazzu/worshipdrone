import { useEffect, useMemo, useRef, useState } from 'react';
import './App.css';
import {
  DroneEngine,
  type DroneParams,
  type LayerParams,
  type LfoWaveform,
  type ScaleType,
  type Waveform,
} from './audio/engine';

type PresetName =
  | 'Prayer'
  | 'Build'
  | 'Soak'
  | 'Dark'
  | 'Radiance'
  | 'Cathedral'
  | 'Midnight'
  | 'Ascend';

const ROOT_NOTES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const SCALES: ScaleType[] = ['major', 'minor', 'lydian', 'mixolydian'];
const WAVEFORMS: Waveform[] = ['sine', 'triangle', 'sawtooth', 'square'];
const LFO_WAVEFORMS: LfoWaveform[] = ['sine', 'triangle', 'sawtooth', 'square'];

const makeLayer = (layerIndex: number): LayerParams => ({
  waveform: layerIndex % 2 === 0 ? 'sine' : 'triangle',
  level: 0.62 - layerIndex * 0.08,
  pan: layerIndex % 2 === 0 ? -0.2 + layerIndex * 0.1 : 0.2 - layerIndex * 0.08,
  octaveOffset: layerIndex === 0 ? -1 : layerIndex === 1 ? 0 : layerIndex === 2 ? 1 : 0,
  detune: layerIndex === 3 ? 6 : layerIndex === 2 ? -4 : 0,
  filterCutoff: 2400 + layerIndex * 450,
  filterResonance: 0.8,
  attack: 2.6 + layerIndex * 0.2,
  release: 4.8 + layerIndex * 0.5,
  mute: false,
  solo: false,
  driftRate: 0.18 + layerIndex * 0.04,
  driftAmount: 0.45 - layerIndex * 0.06,
});

const basePreset: DroneParams = {
  rootNote: 'D',
  scale: 'major',
  density: 0.55,
  layers: [makeLayer(0), makeLayer(1), makeLayer(2), makeLayer(3)],
  modulation: {
    lfoWaveform: 'sine',
    lfoRate: 0.09,
    lfoDepth: 0.42,
    lfoToFilter: 0.54,
    lfoToPan: 0.25,
    lfoToPitch: 0.18,
    lfoToAmp: 0.22,
    movementRate: 0.18,
    movementAmount: 0.36,
  },
  delay: {
    time: 0.56,
    feedback: 0.34,
    mix: 0.26,
    width: 0.58,
  },
  reverb: {
    size: 0.54,
    decay: 0.6,
    damping: 0.35,
    preDelay: 0.03,
    mix: 0.48,
    shimmerAmount: 0.28,
    shimmerTone: 0.54,
  },
  master: {
    highpass: 32,
    lowpass: 12000,
    tilt: 0,
    stereoWidth: 0.65,
    masterVolume: 0.58,
  },
};

const PRESETS: Record<PresetName, DroneParams> = {
  Prayer: basePreset,
  Build: {
    ...basePreset,
    rootNote: 'E',
    scale: 'mixolydian',
    density: 0.7,
    modulation: { ...basePreset.modulation, lfoRate: 0.13, lfoDepth: 0.48, lfoToAmp: 0.28 },
    delay: { ...basePreset.delay, time: 0.43, feedback: 0.4, mix: 0.29 },
    reverb: { ...basePreset.reverb, mix: 0.42, shimmerAmount: 0.36 },
    master: { ...basePreset.master, masterVolume: 0.64, tilt: 0.1 },
  },
  Soak: {
    ...basePreset,
    rootNote: 'C',
    scale: 'lydian',
    density: 0.46,
    modulation: { ...basePreset.modulation, lfoRate: 0.06, movementAmount: 0.5 },
    delay: { ...basePreset.delay, time: 0.68, mix: 0.22 },
    reverb: { ...basePreset.reverb, size: 0.72, decay: 0.72, mix: 0.62, shimmerAmount: 0.52 },
    master: { ...basePreset.master, stereoWidth: 0.78, masterVolume: 0.53 },
  },
  Dark: {
    ...basePreset,
    rootNote: 'A',
    scale: 'minor',
    density: 0.62,
    layers: basePreset.layers.map((layer, i) => ({ ...layer, filterCutoff: 1400 + i * 300, waveform: i === 2 ? 'sawtooth' : layer.waveform })),
    reverb: { ...basePreset.reverb, shimmerAmount: 0.12, shimmerTone: 0.28, damping: 0.5 },
    master: { ...basePreset.master, highpass: 44, tilt: -0.2, masterVolume: 0.52 },
  },
  Radiance: {
    ...basePreset,
    rootNote: 'G',
    scale: 'major',
    layers: basePreset.layers.map((layer, i) => ({ ...layer, waveform: i % 2 === 0 ? 'triangle' : 'sine', detune: i * 3 })),
    modulation: { ...basePreset.modulation, lfoToPan: 0.48, lfoToPitch: 0.24 },
    reverb: { ...basePreset.reverb, shimmerAmount: 0.66, shimmerTone: 0.82 },
  },
  Cathedral: {
    ...basePreset,
    rootNote: 'F',
    scale: 'lydian',
    density: 0.5,
    delay: { ...basePreset.delay, time: 0.75, feedback: 0.46, mix: 0.34, width: 0.8 },
    reverb: { ...basePreset.reverb, size: 0.9, decay: 0.82, preDelay: 0.06, mix: 0.68 },
    master: { ...basePreset.master, stereoWidth: 0.85, lowpass: 9800 },
  },
  Midnight: {
    ...basePreset,
    rootNote: 'Bb',
    scale: 'minor',
    density: 0.64,
    layers: basePreset.layers.map((layer, i) => ({ ...layer, waveform: i === 1 ? 'square' : 'triangle', attack: 1.8 + i * 0.2, release: 3.8 + i * 0.4 })),
    modulation: { ...basePreset.modulation, lfoWaveform: 'triangle', lfoDepth: 0.52, movementRate: 0.26 },
    master: { ...basePreset.master, highpass: 52, tilt: -0.28, masterVolume: 0.5 },
  },
  Ascend: {
    ...basePreset,
    rootNote: 'D',
    scale: 'mixolydian',
    density: 0.74,
    layers: basePreset.layers.map((layer, i) => ({ ...layer, octaveOffset: i === 0 ? -1 : i === 3 ? 1 : 0, waveform: i === 2 ? 'sawtooth' : layer.waveform })),
    modulation: { ...basePreset.modulation, lfoWaveform: 'sawtooth', lfoRate: 0.16, lfoToFilter: 0.62, lfoToAmp: 0.35 },
    delay: { ...basePreset.delay, time: 0.38, feedback: 0.48, mix: 0.36, width: 0.92 },
    reverb: { ...basePreset.reverb, mix: 0.5, shimmerAmount: 0.44 },
    master: { ...basePreset.master, tilt: 0.2, masterVolume: 0.66 },
  },
};

function App() {
  const engineRef = useRef<DroneEngine | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [activePreset, setActivePreset] = useState<PresetName>('Prayer');
  const [params, setParams] = useState<DroneParams>(PRESETS.Prayer);

  const displayScale = useMemo(() => params.scale[0].toUpperCase() + params.scale.slice(1), [params.scale]);

  useEffect(() => {
    engineRef.current = new DroneEngine();
    return () => {
      engineRef.current?.stop();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (isPlaying) {
      engineRef.current?.setParams(params);
    }
  }, [params, isPlaying]);

  const setLayer = (idx: number, patch: Partial<LayerParams>) => {
    setParams((prev) => {
      const layers = prev.layers.map((layer, layerIndex) =>
        layerIndex === idx ? { ...layer, ...patch } : layer,
      );
      return { ...prev, layers };
    });
  };

  const toggleLayerSolo = (idx: number) => {
    setParams((prev) => {
      const layers = prev.layers.map((layer, layerIndex) =>
        layerIndex === idx ? { ...layer, solo: !layer.solo } : layer,
      );
      return { ...prev, layers };
    });
  };

  const handleToggleAudio = async () => {
    if (!engineRef.current) return;

    if (isPlaying) {
      engineRef.current.stop();
      setIsPlaying(false);
      return;
    }

    await engineRef.current.start(params);
    setIsPlaying(true);
  };

  const handlePreset = (preset: PresetName) => {
    setActivePreset(preset);
    setParams(PRESETS[preset]);
  };

  return (
    <main className="app-shell">
      <section className="panel">
        <header className="top">
          <div>
            <h1>Ambient Drone Generator</h1>
            <p>Four-layer worship drone synth with deep modulation, expanded FX, and safe master control.</p>
          </div>
          <button className={`transport ${isPlaying ? 'stop' : 'start'}`} onClick={handleToggleAudio}>
            {isPlaying ? 'Stop' : 'Start'} Audio
          </button>
        </header>

        <section className="ui-section">
          <h2>Presets</h2>
          <div className="preset-row">
            {(Object.keys(PRESETS) as PresetName[]).map((name) => (
              <button
                key={name}
                className={`preset ${name === activePreset ? 'active' : ''}`}
                onClick={() => handlePreset(name)}
              >
                {name}
              </button>
            ))}
          </div>
          <div className="meta-row">
            <label>
              Root Note
              <select
                value={params.rootNote}
                onChange={(e) => setParams((p) => ({ ...p, rootNote: e.target.value }))}
              >
                {ROOT_NOTES.map((note) => (
                  <option key={note} value={note}>
                    {note}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Scale
              <select
                value={params.scale}
                onChange={(e) => setParams((p) => ({ ...p, scale: e.target.value as ScaleType }))}
              >
                {SCALES.map((scale) => (
                  <option key={scale} value={scale}>
                    {scale[0].toUpperCase() + scale.slice(1)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Density
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={params.density}
                onChange={(e) => setParams((p) => ({ ...p, density: Number(e.target.value) }))}
              />
              <small>{params.density.toFixed(2)}</small>
            </label>
            <div className="now-playing">
              <strong>Current Pad:</strong> {params.rootNote} {displayScale}
            </div>
          </div>
        </section>

        <section className="ui-section">
          <h2>Layers</h2>
          <div className="layers-grid">
            {params.layers.map((layer, i) => (
              <article className="layer-card" key={`layer-${i}`}>
                <header>
                  <h3>Layer {i + 1}</h3>
                  <div className="row-buttons">
                    <button className={layer.mute ? 'mini active' : 'mini'} onClick={() => setLayer(i, { mute: !layer.mute })}>
                      Mute
                    </button>
                    <button className={layer.solo ? 'mini active' : 'mini'} onClick={() => toggleLayerSolo(i)}>
                      Solo
                    </button>
                  </div>
                </header>

                <label>
                  Waveform
                  <select value={layer.waveform} onChange={(e) => setLayer(i, { waveform: e.target.value as Waveform })}>
                    {WAVEFORMS.map((wave) => (
                      <option key={wave} value={wave}>
                        {wave}
                      </option>
                    ))}
                  </select>
                </label>

                {[
                  ['level', 'Level', 0, 1, 0.01],
                  ['pan', 'Pan', -1, 1, 0.01],
                  ['octaveOffset', 'Octave', -2, 2, 1],
                  ['detune', 'Detune (cents)', -50, 50, 1],
                  ['filterCutoff', 'Filter Cutoff', 120, 12000, 1],
                  ['filterResonance', 'Filter Q', 0.1, 16, 0.1],
                  ['attack', 'Attack (s)', 0.05, 8, 0.01],
                  ['release', 'Release (s)', 0.05, 10, 0.01],
                  ['driftRate', 'Drift Rate', 0.01, 1, 0.01],
                  ['driftAmount', 'Drift Amount', 0, 1, 0.01],
                ].map(([key, label, min, max, step]) => {
                  const typedKey = key as keyof LayerParams;
                  const value = layer[typedKey] as number;
                  return (
                    <label key={`${i}-${key}`}>
                      {label}
                      <input
                        type="range"
                        min={min}
                        max={max}
                        step={step}
                        value={value}
                        onChange={(e) => setLayer(i, { [typedKey]: Number(e.target.value) } as Partial<LayerParams>)}
                      />
                      <small>{value.toFixed(typedKey === 'octaveOffset' ? 0 : 2)}</small>
                    </label>
                  );
                })}
              </article>
            ))}
          </div>
        </section>

        <section className="ui-section">
          <h2>Mod</h2>
          <div className="control-grid">
            <label>
              LFO Waveform
              <select
                value={params.modulation.lfoWaveform}
                onChange={(e) =>
                  setParams((p) => ({ ...p, modulation: { ...p.modulation, lfoWaveform: e.target.value as LfoWaveform } }))
                }
              >
                {LFO_WAVEFORMS.map((wave) => (
                  <option key={wave} value={wave}>
                    {wave}
                  </option>
                ))}
              </select>
            </label>
            {[
              ['lfoRate', 'LFO Rate (Hz)', 0.01, 2, 0.01],
              ['lfoDepth', 'LFO Depth', 0, 1, 0.01],
              ['lfoToFilter', 'LFO → Filter', 0, 1, 0.01],
              ['lfoToPan', 'LFO → Pan', 0, 1, 0.01],
              ['lfoToPitch', 'LFO → Pitch Drift', 0, 1, 0.01],
              ['lfoToAmp', 'LFO → Tremolo', 0, 1, 0.01],
              ['movementRate', 'Movement Rate', 0, 1, 0.01],
              ['movementAmount', 'Movement Amount', 0, 1, 0.01],
            ].map(([key, label, min, max, step]) => {
              const typedKey = key as keyof DroneParams['modulation'];
              const value = params.modulation[typedKey] as number;
              return (
                <label key={key} className="control">
                  <span>{label}</span>
                  <input
                    type="range"
                    min={min}
                    max={max}
                    step={step}
                    value={value}
                    onChange={(e) =>
                      setParams((p) => ({
                        ...p,
                        modulation: { ...p.modulation, [typedKey]: Number(e.target.value) },
                      }))
                    }
                  />
                  <small>{value.toFixed(2)}</small>
                </label>
              );
            })}
          </div>
        </section>

        <section className="ui-section">
          <h2>FX</h2>
          <h3>Delay</h3>
          <div className="control-grid">
            {[
              ['time', 'Time (s)', 0.02, 1.5, 0.01],
              ['feedback', 'Feedback', 0, 0.95, 0.01],
              ['mix', 'Mix', 0, 1, 0.01],
              ['width', 'Ping-Pong Width', 0, 1, 0.01],
            ].map(([key, label, min, max, step]) => {
              const typedKey = key as keyof DroneParams['delay'];
              const value = params.delay[typedKey] as number;
              return (
                <label key={key} className="control">
                  <span>{label}</span>
                  <input
                    type="range"
                    min={min}
                    max={max}
                    step={step}
                    value={value}
                    onChange={(e) =>
                      setParams((p) => ({ ...p, delay: { ...p.delay, [typedKey]: Number(e.target.value) } }))
                    }
                  />
                  <small>{value.toFixed(2)}</small>
                </label>
              );
            })}
          </div>

          <h3>Reverb + Shimmer</h3>
          <div className="control-grid">
            {[
              ['size', 'Size', 0, 1, 0.01],
              ['decay', 'Decay', 0, 1, 0.01],
              ['damping', 'Damping', 0, 1, 0.01],
              ['preDelay', 'Pre-delay (s)', 0, 0.3, 0.001],
              ['mix', 'Mix', 0, 1, 0.01],
              ['shimmerAmount', 'Shimmer Amount', 0, 1, 0.01],
              ['shimmerTone', 'Shimmer Tone', 0, 1, 0.01],
            ].map(([key, label, min, max, step]) => {
              const typedKey = key as keyof DroneParams['reverb'];
              const value = params.reverb[typedKey] as number;
              return (
                <label key={key} className="control">
                  <span>{label}</span>
                  <input
                    type="range"
                    min={min}
                    max={max}
                    step={step}
                    value={value}
                    onChange={(e) =>
                      setParams((p) => ({ ...p, reverb: { ...p.reverb, [typedKey]: Number(e.target.value) } }))
                    }
                  />
                  <small>{value.toFixed(3)}</small>
                </label>
              );
            })}
          </div>
        </section>

        <section className="ui-section">
          <h2>Master</h2>
          <div className="control-grid">
            {[
              ['highpass', 'Highpass (Hz)', 20, 400, 1],
              ['lowpass', 'Lowpass (Hz)', 2000, 18000, 1],
              ['tilt', 'Tone Tilt', -1, 1, 0.01],
              ['stereoWidth', 'Stereo Width', 0, 1, 0.01],
              ['masterVolume', 'Safety Gain', 0, 1, 0.01],
            ].map(([key, label, min, max, step]) => {
              const typedKey = key as keyof DroneParams['master'];
              const value = params.master[typedKey] as number;
              return (
                <label key={key} className="control">
                  <span>{label}</span>
                  <input
                    type="range"
                    min={min}
                    max={max}
                    step={step}
                    value={value}
                    onChange={(e) =>
                      setParams((p) => ({ ...p, master: { ...p.master, [typedKey]: Number(e.target.value) } }))
                    }
                  />
                  <small>{value.toFixed(typedKey === 'highpass' || typedKey === 'lowpass' ? 0 : 2)}</small>
                </label>
              );
            })}
          </div>
        </section>
      </section>
    </main>
  );
}

export default App;
