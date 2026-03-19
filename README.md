# Ambient Drone Generator

A GitHub-ready React + TypeScript + Vite web app for creating worship-friendly ambient drone pads in the browser.

## Features

- Web Audio API engine in `src/audio/engine.ts`
- Layered oscillators per voice, including:
  - sine (required)
  - triangle
  - sawtooth
- Auto-generated in-key voices using worship-safe intervals
- Long attack/release envelopes for smooth evolving pads
- Convolution reverb with wet/dry mix control
- Optional shimmer-like octave-up layer
- Preset scenes:
  - Prayer
  - Build
  - Soak
  - Dark
- Modern, responsive UI controls for:
  - Root note
  - Scale
  - Density
  - Shimmer amount
  - Drift
  - Filter cutoff
  - Reverb mix
  - Master volume
- Start/Stop transport with proper `AudioContext.resume()` handling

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

## Deploying to GitHub Pages

Simple option:

1. Build the app:
   ```bash
   npm run build
   ```
2. Deploy `dist/` using your preferred method:
   - `gh-pages` package
   - GitHub Actions workflow
   - manual upload for static hosting

Recommended Vite tweaks for Pages:

- In `vite.config.ts`, set:
  ```ts
  export default defineConfig({
    base: '/ambient-drone-generator/',
  });
  ```
  (Use your repository name as the base path.)

- Ensure your deployment action publishes the `dist` folder.

## Project Structure

```text
src/
  audio/
    engine.ts      # Web Audio synth + scheduler
  App.tsx          # UI and transport controls
  App.css          # Styling
```

## Notes

- Browser autoplay policies require a user gesture before audio can start.
- The Start button handles this by resuming the `AudioContext` on click.

## License

MIT
