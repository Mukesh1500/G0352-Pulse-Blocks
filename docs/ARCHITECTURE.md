# Architecture Overview

Pulse Blocks combines a semantic HTML/CSS landing layer with a full-viewport **Phaser 3** WebGL/Canvas stage.

## Rendering Layers

1. **Phaser 3 Stage (`#phaser-stage`)**
   - Mounted as a transparent, `Phaser.Scale.RESIZE` canvas behind the landing UI.
   - Displays `LandingScene` on load and swaps to `Level1Scene`–`Level10Scene` during gameplay.
2. **HTML/CSS Shell (`.page-shell`)**
   - Provides crisp typography (`Outfit` and `Plus Jakarta Sans`), the level-select grid, and the accessible "How To Play" modal.
   - Hidden automatically during gameplay via the `body.in-game` class.
