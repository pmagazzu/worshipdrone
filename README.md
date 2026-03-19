# Ambient Drone Generator

A React + TypeScript + Vite worship drone instrument with multi-layer synthesis, deep modulation, and expanded spatial FX.

## Feature Highlights

### Layers + Mixer

- 4 independent drone layers (minimum baseline)
- Per-layer controls:
  - waveform (`sine`, `triangle`, `sawtooth`, `square`)
  - level
  - pan
  - octave offset
  - detune
  - filter cutoff
  - filter resonance
  - attack
  - release
  - drift rate + drift amount
- Per-layer mute / solo buttons

### Modulation

- Global LFO with waveform, rate, depth
- LFO destination amounts for:
  - filter cutoff movement
  - pan movement
  - pitch fine drift
  - amplitude tremolo
- Slow evolving movement/random walk controls (`movementRate`, `movementAmount`)

### FX

- Delay section:
  - time
  - feedback
  - mix
  - ping-pong/stereo width behavior
- Reverb section:
  - size
  - decay
  - damping/tone behavior
  - pre-delay
  - mix
- Shimmer retained and expanded:
  - shimmer amount
  - shimmer tone

### Master

- EQ-style tone shaping:
  - highpass
  - lowpass
  - tilt (low-vs-high balance)
- Stereo width control
- Limiter/safety stage before output
- Master safety gain control

### UX + Presets

- Reliable Start/Stop transport with `AudioContext.resume()` handling
- Sectioned UI: **Presets**, **Layers**, **Mod**, **FX**, **Master**
- 8 presets included:
  - Prayer
  - Build
  - Soak
  - Dark
  - Radiance
  - Cathedral
  - Midnight
  - Ascend

## Tech Stack

- React 19
- TypeScript
- Vite
- Web Audio API

## Getting Started

```bash
npm install
npm run dev
```

Open the local URL shown in terminal (typically `http://localhost:5173`).

## NPM Scripts

- `npm run dev` – start Vite dev server
- `npm run build` – production build
- `npm run preview` – preview production build locally
- `npm run lint` – run ESLint

## Project Structure

```text
src/
  audio/
    engine.ts      # Multi-layer synth engine, modulation, FX graph, limiter
  App.tsx          # Full control surface + presets
  App.css          # Sectioned UI styling
```

## Usage Notes

- Start with the **Prayer** preset for balanced headroom.
- Increase `density` before pushing individual layer levels hard.
- If things get too bright, lower shimmer tone and reduce master tilt.
- For wider ambient space, raise delay width and master stereo width gradually.
- Keep output safe by leaving a little room on master volume.

## License

MIT
