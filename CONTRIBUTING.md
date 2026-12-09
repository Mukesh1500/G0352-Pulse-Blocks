# Contributing to Pulse Blocks

Thank you for helping improve **Pulse Blocks**!

## Getting Started

1. Clone the repository:
   ```bash
   git clone https://github.com/Mukesh1500/G0352-Pulse-Blocks.git
   cd G0352-Pulse-Blocks
   ```
2. Start a local HTTP server (required for ES Modules):
   ```bash
   python -m http.server 8080
   ```
3. Open `http://localhost:8080` in your browser and open DevTools to verify there are no console errors.

## Code Guidelines

- **Zero-Bundler ES Modules:** Keep all imports relative with explicit `.js` extensions (e.g., `import { rhythmAudio } from '../audio/RhythmAudio.js';`).
- **Scene Conventions:** Each level scene should subclass `Phaser.Scene`, define its `BPM` and `BEAT_MS` constants at the top, and dispatch `pulseblocks:return-title` when returning to the title screen.
- **Accessibility:** Respect `prefers-reduced-motion` and keep keyboard navigation (`Space`, `Escape`, focus-visible outlines) intact.
