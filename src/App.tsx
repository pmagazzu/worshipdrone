import { useEffect, useMemo, useRef, useState } from 'react';
import './App.css';
import { DroneEngine, type DroneParams, type ScaleType } from './audio/engine';

type PresetName = 'Prayer' | 'Build' | 'Soak' | 'Dark';

const ROOT_NOTES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const SCALES: ScaleType[] = ['major', 'minor', 'lydian', 'mixolydian'];

const PRESETS: Record<PresetName, DroneParams> = {
  Prayer: {
    rootNote: 'D',
    scale: 'major',
    density: 0.35,
    shimmerAmount: 0.22,
    drift: 0.2,
    filterCutoff: 2600,
    reverbMix: 0.46,
    masterVolume: 0.55,
  },
  Build: {
    rootNote: 'E',
    scale: 'mixolydian',
    density: 0.72,
    shimmerAmount: 0.4,
    drift: 0.34,
    filterCutoff: 3600,
    reverbMix: 0.35,
    masterVolume: 0.62,
  },
  Soak: {
    rootNote: 'C',
    scale: 'lydian',
    density: 0.58,
    shimmerAmount: 0.58,
    drift: 0.27,
    filterCutoff: 3000,
    reverbMix: 0.6,
    masterVolume: 0.52,
  },
  Dark: {
    rootNote: 'A',
    scale: 'minor',
    density: 0.48,
    shimmerAmount: 0.12,
    drift: 0.42,
    filterCutoff: 1400,
    reverbMix: 0.54,
    masterVolume: 0.5,
  },
};

const KNOB_CONFIG: Array<{
  key: keyof DroneParams;
  label: string;
  min: number;
  max: number;
  step: number;
  format?: (v: number) => string;
}> = [
  { key: 'density', label: 'Density', min: 0, max: 1, step: 0.01 },
  { key: 'shimmerAmount', label: 'Shimmer Amount', min: 0, max: 1, step: 0.01 },
  { key: 'drift', label: 'Drift', min: 0, max: 1, step: 0.01 },
  {
    key: 'filterCutoff',
    label: 'Filter Cutoff',
    min: 350,
    max: 6500,
    step: 1,
    format: (v) => `${Math.round(v)} Hz`,
  },
  { key: 'reverbMix', label: 'Reverb Mix', min: 0, max: 1, step: 0.01 },
  { key: 'masterVolume', label: 'Master Volume', min: 0, max: 1, step: 0.01 },
];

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
            <p>Worship-friendly background pads with soft movement and long evolving tails.</p>
          </div>
          <button className={`transport ${isPlaying ? 'stop' : 'start'}`} onClick={handleToggleAudio}>
            {isPlaying ? 'Stop' : 'Start'} Audio
          </button>
        </header>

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

          <div className="now-playing">
            <strong>Current Pad:</strong> {params.rootNote} {displayScale}
          </div>
        </div>

        <div className="control-grid">
          {KNOB_CONFIG.map((cfg) => {
            const value = params[cfg.key] as number;
            const label = cfg.format ? cfg.format(value) : value.toFixed(2);

            return (
              <label key={cfg.key} className="control">
                <span>{cfg.label}</span>
                <input
                  type="range"
                  min={cfg.min}
                  max={cfg.max}
                  step={cfg.step}
                  value={value}
                  onChange={(e) =>
                    setParams((p) => ({
                      ...p,
                      [cfg.key]: Number(e.target.value),
                    }))
                  }
                />
                <small>{label}</small>
              </label>
            );
          })}
        </div>
      </section>
    </main>
  );
}

export default App;
