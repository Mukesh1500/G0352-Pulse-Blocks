# Architecture Overview

Pulse Blocks combines a semantic HTML/CSS landing layer with a full-viewport **Phaser 3** WebGL/Canvas stage.

## Rendering Layers

1. **Phaser 3 Stage (`#phaser-stage`)**
   - Mounted as a transparent, `Phaser.Scale.RESIZE` canvas behind the landing UI.
   - Displays `LandingScene` on load and swaps to `Level1Scene`–`Level10Scene` during gameplay.
2. **HTML/CSS Shell (`.page-shell`)**
   - Provides crisp typography (`Outfit` and `Plus Jakarta Sans`), the level-select grid, and the accessible "How To Play" modal.
   - Hidden automatically during gameplay via the `body.in-game` class.

## DOM ↔ Phaser Event Bridge

Communication between the HTML landing page and Phaser scenes uses standard browser `CustomEvent`s and a global hook in `src/main.js`:

- **`pulseblocks:start`** — Dispatched on `window` when the user starts Level 1 or picks a level from the grid. Detail includes `{ game, nextSceneKey }`.
- **`pulseblocks:return-title`** — Dispatched by in-game HUD buttons (`← TITLE` / `BACK TO TITLE`) to stop active level scenes, remove `body.in-game`, and restart `LandingScene`.
- **`window.PulseBlocks`** — Exposes `{ game, onStartGame, startGame }` for external integrations or custom level launchers.

## Audio Synthesis (`RhythmAudio`)

`src/audio/RhythmAudio.js` exports a singleton `rhythmAudio` instance built on `AudioContext`:

- **Browser Autoplay Policy:** `rhythmAudio.unlock()` is called on the first Start / Level button click so `AudioContext` resumes cleanly.
- **Procedural Cues:** All sound effects (beat ticks, measure accents, block breaks, rhythm switches, pattern shifts, misses, and victory chords) are synthesized with `OscillatorNode` and `GainNode` envelopes—no external `.mp3`/`.wav` assets are needed.
- **Mute Toggle:** `setMuted(boolean)` and `isMuted()` allow scenes to toggle audio without tearing down the context.

## Scene Registration & Progression

All scenes are registered in `src/main.js` in order:

`[LandingScene, Level1Scene, Level2Scene, ..., Level10Scene]`

- **Direct Launch:** Clicking `START GAME` launches `Level1Scene`; clicking any button in `.level-grid` launches its corresponding `LevelNScene`.
- **Responsive Layout:** `LandingScene` observes `#blocks-slot` via `ResizeObserver` and `document.fonts.ready` to align its Phaser-rendered neon blocks with the DOM layout.
