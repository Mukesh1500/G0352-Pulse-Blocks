# Changelog

All notable changes to **Pulse Blocks** are documented in this file.

## [1.0.0] — Initial Release

- Added Phaser 3.87.0 landing stage (`LandingScene.js`) with beat-synced neon blocks, star particles, and sound-wave arcs.
- Added 10 playable rhythm levels (`Level1Scene.js` through `Level10Scene.js`).
- Added procedural Web Audio synthesizer (`RhythmAudio.js`).
- Added responsive landing UI, level selector, and accessible "How To Play" modal (`index.html`, `styles.css`).

## [1.0.1] — Documentation & Code Cleanup

- Added `README.md`, `docs/ARCHITECTURE.md`, `CONTRIBUTING.md`, `package.json`, and `.gitignore`.
- Added SEO and Open Graph metadata in `index.html`.
- Consolidated level scene cleanup and button bindings in `src/main.js`.
- Expanded JSDoc documentation across `src/main.js`, `src/audio/RhythmAudio.js`, and `src/scenes/LandingScene.js`.
