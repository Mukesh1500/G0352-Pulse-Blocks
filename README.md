# Pulse Blocks

**Feel the Beat. Break the Blocks.**

Pulse Blocks is a 2D neon rhythm-action web game built with **Phaser 3** and the **Web Audio API**. Time every strike to the synthesized beat across 10 escalating levels—one missed beat changes everything.

## Table of Contents

- [Features](#features)
- [Levels](#levels)
- [How to Play](#how-to-play)
- [Tech Stack](#tech-stack)
- [Running Locally](#running-locally)
- [Project Structure](#project-structure)
- [Documentation](#documentation)
- [Browser Compatibility](#browser-compatibility)
- [Troubleshooting](#troubleshooting)

## Features

- **10 Handcrafted Rhythm Levels** — Progress from foundational single-pulse timing to multi-lane relays, pattern shifts, echoes, and pulse locks.
- **Zero-Asset Web Audio Synthesizer** — Procedural beat ticks, flash accents, block-break chimes, switch cues, and completion chords generated in real time via `RhythmAudio`.
- **Phaser 3 Neon Stage** — Responsive full-viewport canvas with pulsing neon blocks, beat rings, star particles, and reduced-motion support.
- **Accessible Landing & Modal UI** — Keyboard-friendly "How To Play" dialog, live status announcements, and direct level-select buttons.

## Levels

| Level | Title | Tempo | Scene Key |
| :---: | :--- | :---: | :--- |
| 1 | First Pulse | 86 BPM | `Level1Scene` |
| 2 | Switchbeat | 86 BPM | `Level2Scene` |
| 3 | Beat Rush | 80 BPM | `Level3Scene` |
| 4 | Split Pulse | 80 BPM | `Level4Scene` |
| 5 | Shifting Pulse | 80 BPM | `Level5Scene` |
| 6 | Echo Pulse | 80 BPM | `Level6Scene` |
| 7 | Pulse Lock | 80 BPM | `Level7Scene` |
| 8 | Pulse Cascade | 80 BPM | `Level8Scene` |
| 9 | Pulse Relay | 80 BPM | `Level9Scene` |
| 10 | Pulse Master | 80 BPM | `Level10Scene` |

## How to Play

1. **Watch the Pulse** — Each neon block swells and brightens right as its beat arrives.
2. **Strike on Time** — Press `Space`, click, or tap on the peak glow to shatter blocks and build your streak.
3. **Protect the Streak** — Watch out for purple echo cues (ignore them!) and tempo/pattern shifts in later levels. Clear all 10 levels before time or lives run out.

### Controls

- **Strike / Action:** `Space`, Mouse Click, or Touch Tap
- **Close Modal:** `Escape`
- **Return to Title:** `← TITLE` HUD button

## Tech Stack

- **Game Engine:** [Phaser 3.87.0](https://phaser.io/) (via jsDelivr CDN)
- **Language:** Vanilla JavaScript (native ES Modules, no bundler required)
- **Audio:** Web Audio API (`AudioContext` / procedural oscillators)
- **Styling & Typography:** CSS3 with `Outfit` and `Plus Jakarta Sans` (Google Fonts)

## Running Locally

Because the project uses native ES Modules (`<script type="module">`), serve the directory over HTTP rather than opening `index.html` directly via `file://`:

```bash
# Option 1: Python 3
python -m http.server 8080

# Option 2: Node.js (npx)
npx serve .

# Option 3: VS Code
# Right-click index.html -> "Open with Live Server"
```

Then open `http://localhost:8080` (or the port printed by your server) in a modern browser.

## Project Structure

```text
Pulse_block/
├── index.html                  # Landing UI shell, level-select grid, and How To Play modal
├── styles.css                  # Neon theme, responsive layout, and modal styles
├── package.json                # Project metadata and local serve scripts
└── src/
    ├── main.js                 # Phaser 3 initialization, DOM bindings, and scene transitions
    ├── audio/
    │   └── RhythmAudio.js      # Procedural Web Audio synthesizer
    └── scenes/
        ├── LandingScene.js     # Animated background stage & pulsing title blocks
        ├── Level1Scene.js      # Level 1: First Pulse
        ├── Level2Scene.js      # Level 2: Switchbeat
        ├── Level3Scene.js      # Level 3: Beat Rush
        ├── Level4Scene.js      # Level 4: Split Pulse
        ├── Level5Scene.js      # Level 5: Shifting Pulse
        ├── Level6Scene.js      # Level 6: Echo Pulse
        ├── Level7Scene.js      # Level 7: Pulse Lock
        ├── Level8Scene.js      # Level 8: Pulse Cascade
        ├── Level9Scene.js      # Level 9: Pulse Relay
        └── Level10Scene.js     # Level 10: Pulse Master
```

## Documentation

- [Architecture Overview](docs/ARCHITECTURE.md)
- [Contributing Guide](CONTRIBUTING.md)
- [Changelog](CHANGELOG.md)

## Browser Compatibility

Pulse Blocks runs in any modern evergreen browser supporting ES Modules, WebGL/Canvas 2D, and the Web Audio API (Chrome, Edge, Firefox, and Safari).

## Troubleshooting

- **"Phaser failed to initialize. Please serve over HTTP."** — Ensure you are accessing the app through a local HTTP server (`http://localhost:...`) rather than opening `index.html` directly from disk (`file://`), and that your browser can load Phaser 3.87.0 from jsDelivr.
- **No sound on load** — Browsers suspend `AudioContext` until a user gesture occurs. Clicking **START GAME** or any level button automatically unlocks audio.
