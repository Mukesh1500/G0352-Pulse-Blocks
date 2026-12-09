/** Ambient tempo (BPM) driving the landing page pulse animation. */
const BPM = 112;
const BEAT_MS = 60000 / BPM;

/** Color palette and phase offsets for the 4 floating title blocks. */
const BLOCK_THEMES = [
  { fill: 0x183b60, stroke: 0x61e6ff, glow: 0x61e6ff, phase: 0 },
  { fill: 0x34265a, stroke: 0xc49aff, glow: 0xc49aff, phase: 0.45 },
  { fill: 0x183b60, stroke: 0x61e6ff, glow: 0x61e6ff, phase: 0.9 },
  { fill: 0x53334c, stroke: 0xff9ab7, glow: 0xff9ab7, phase: 1.35 }
];

/**
 * Animated landing scene for Pulse Blocks.
 * Renders the midnight-purple glow, twinkling star particles,
 * flanking sound-wave arcs, and 4 beat-pulsing neon blocks.
 */
export class LandingScene extends Phaser.Scene {
  constructor() {
    super({ key: 'LandingScene' });
    this.stars = [];
    this.blocks = [];
    this.leftWaves = null;
    this.rightWaves = null;
    this.auraSprite = null;
    this.beatRing = null;
    this.reducedMotion = false;
    this.lastBeatIndex = -1;
    this.slotRect = null;
  }

  create() {
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.createAuraTexture();
    this.createStarTexture();
    this.buildBackgroundAura();
    this.buildStarfield();
    this.buildBeatRing();
    this.buildNeonBlocks();

    this.syncLayout();
    this.scale.on('resize', this.handleResize, this);

    document.body.classList.add('phaser-ready');
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.handleResize, this);
    });
  }

  /**
   * Generates a smooth radial violet glow texture once on an offscreen canvas.
   */
  createAuraTexture() {
    if (this.textures.exists('violet-aura')) return;

    const size = 512;
    const canvasTex = this.textures.createCanvas('violet-aura', size, size);
    const ctx = canvasTex.getContext();
    const center = size / 2;
    const grad = ctx.createRadialGradient(center, center, 0, center, center, center);

    grad.addColorStop(0, 'rgba(102, 58, 213, 0.46)');
    grad.addColorStop(0.45, 'rgba(102, 58, 213, 0.20)');
    grad.addColorStop(1, 'rgba(102, 58, 213, 0)');

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    canvasTex.refresh();
  }

  /**
   * Generates a soft glowing dot texture for star-like background particles.
   */
  createStarTexture() {
    if (this.textures.exists('star-dot')) return;

    const size = 24;
    const canvasTex = this.textures.createCanvas('star-dot', size, size);
    const ctx = canvasTex.getContext();
    const center = size / 2;
    const grad = ctx.createRadialGradient(center, center, 0, center, center, center);

    grad.addColorStop(0, 'rgba(232, 226, 255, 1)');
    grad.addColorStop(0.35, 'rgba(194, 185, 255, 0.65)');
    grad.addColorStop(1, 'rgba(194, 185, 255, 0)');

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    canvasTex.refresh();
  }

  buildBackgroundAura() {
    this.auraSprite = this.add.image(0, 0, 'violet-aura');
    this.auraSprite.setBlendMode(Phaser.BlendModes.SCREEN);
    this.auraSprite.setDepth(0);
  }

  buildStarfield() {
    const { width, height } = this.scale;
    const starCount = 46;
    const tints = [0xc2b9ff, 0x9c90f2, 0xd8faff, 0xe0c8ff];

    this.stars = [];
    for (let i = 0; i < starCount; i++) {
      const sprite = this.add.image(
        Phaser.Math.FloatBetween(0, width),
        Phaser.Math.FloatBetween(0, height),
        'star-dot'
      );

      const baseScale = Phaser.Math.FloatBetween(0.22, 0.62);
      const baseAlpha = Phaser.Math.FloatBetween(0.18, 0.65);

      sprite.setScale(baseScale);
      sprite.setAlpha(baseAlpha);
      sprite.setTint(tints[i % tints.length]);
      sprite.setDepth(1);

      this.stars.push({
        sprite,
        baseScale,
        baseAlpha,
        speedX: Phaser.Math.FloatBetween(-6, 6),
        speedY: Phaser.Math.FloatBetween(-10, -3),
        twinkleSpeed: Phaser.Math.FloatBetween(1.1, 2.6),
        twinkleOffset: Phaser.Math.FloatBetween(0, Math.PI * 2)
      });
    }
  }

  buildBeatRing() {
    this.beatRing = this.add.graphics();
    this.beatRing.setDepth(2);
  }

  buildNeonBlocks() {
    this.leftWaves = this.add.graphics();
    this.rightWaves = this.add.graphics();
    this.leftWaves.setDepth(3);
    this.rightWaves.setDepth(3);

    this.blocks = BLOCK_THEMES.map((theme, index) => {
      const container = this.add.container(0, 0);
      container.setDepth(4);

      const pulseRingGfx = this.add.graphics();
      const glowGfx = this.add.graphics();
      const bodyGfx = this.add.graphics();
      const emblemGfx = this.add.graphics();

      container.add([pulseRingGfx, glowGfx, bodyGfx, emblemGfx]);

      const blockData = {
        index,
        theme,
        container,
        pulseRingGfx,
        glowGfx,
        bodyGfx,
        emblemGfx,
        baseX: 0,
        baseY: 0,
        size: 96,
        hoverBoost: 0,
        popBoost: 0
      };

      container.setInteractive(
        new Phaser.Geom.Rectangle(-56, -56, 112, 112),
        Phaser.Geom.Rectangle.Contains
      );

      container.on('pointerover', () => {
        blockData.hoverBoost = 1;
        this.input.setDefaultCursor('pointer');
      });

      container.on('pointerout', () => {
        blockData.hoverBoost = 0;
        this.input.setDefaultCursor('default');
      });

      container.on('pointerdown', () => {
        this.pulseBlock(blockData);
      });

      return blockData;
    });
  }

  /**
   * Draws vector shapes for a single block at the current responsive size.
   */
  drawBlockGraphics(block, size) {
    const half = size / 2;
    const radius = Math.max(10, Math.round(size * 0.17));
    const { fill, stroke, glow } = block.theme;

    block.glowGfx.clear();
    block.glowGfx.lineStyle(Math.max(6, size * 0.11), glow, 0.16);
    block.glowGfx.strokeRoundedRect(-half, -half, size, size, radius);
    block.glowGfx.lineStyle(Math.max(12, size * 0.19), glow, 0.07);
    block.glowGfx.strokeRoundedRect(-half, -half, size, size, radius);

    block.bodyGfx.clear();
    block.bodyGfx.fillStyle(fill, 0.94);
    block.bodyGfx.fillRoundedRect(-half, -half, size, size, radius);
    block.bodyGfx.lineStyle(Math.max(2.2, size * 0.03), stroke, 0.98);
    block.bodyGfx.strokeRoundedRect(-half, -half, size, size, radius);

    // 8-point starburst line motif inside each neon block
    const arm = size * 0.31;
    const diag = arm * 0.68;
    block.emblemGfx.clear();
    block.emblemGfx.lineStyle(Math.max(2, size * 0.028), 0xd8faff, 0.86);

    block.emblemGfx.beginPath();
    block.emblemGfx.moveTo(0, -arm);
    block.emblemGfx.lineTo(0, arm);
    block.emblemGfx.moveTo(-arm, 0);
    block.emblemGfx.lineTo(arm, 0);
    block.emblemGfx.moveTo(-diag * 0.72, -diag);
    block.emblemGfx.lineTo(diag * 0.72, diag);
    block.emblemGfx.moveTo(diag * 0.72, -diag);
    block.emblemGfx.lineTo(-diag * 0.72, diag);
    block.emblemGfx.strokePath();

    block.container.input.hitArea.setTo(-half, -half, size, size);
  }

  /**
   * Draws subtle sound-wave arcs flanking the 4 floating blocks.
   */
  drawSoundWaves(blockSize, totalWidth) {
    const gap = blockSize * 0.24;
    const leftEdge = -totalWidth / 2;
    const rightEdge = totalWidth / 2;
    const strokeW = Math.max(2, blockSize * 0.028);

    const drawSideArcs = (gfx, direction) => {
      gfx.clear();
      gfx.lineStyle(strokeW, 0x8777e5, 0.75);

      const innerOffset = blockSize * 0.32;
      const outerOffset = blockSize * 0.56;
      const innerSpan = blockSize * 0.24;
      const outerSpan = blockSize * 0.4;

      const x1 = direction < 0 ? leftEdge - innerOffset : rightEdge + innerOffset;
      const x2 = direction < 0 ? leftEdge - outerOffset : rightEdge + outerOffset;

      const curve1 = new Phaser.Curves.QuadraticBezier(
        new Phaser.Math.Vector2(x1, -innerSpan),
        new Phaser.Math.Vector2(x1 + direction * blockSize * 0.2, 0),
        new Phaser.Math.Vector2(x1, innerSpan)
      );
      curve1.draw(gfx, 18);

      const curve2 = new Phaser.Curves.QuadraticBezier(
        new Phaser.Math.Vector2(x2, -outerSpan),
        new Phaser.Math.Vector2(x2 + direction * blockSize * 0.32, 0),
        new Phaser.Math.Vector2(x2, outerSpan)
      );
      curve2.draw(gfx, 22);
    };

    drawSideArcs(this.leftWaves, -1);
    drawSideArcs(this.rightWaves, 1);
    void gap;
  }

  /**
   * Aligns Phaser visuals with the viewport and the DOM #blocks-slot anchor.
   */
  syncLayout() {
    const { width, height } = this.scale;
    const slotEl = document.getElementById('blocks-slot');
    const rect = slotEl ? slotEl.getBoundingClientRect() : null;

    const centerX = rect ? rect.left + rect.width / 2 : width / 2;
    const centerY = rect ? rect.top + rect.height / 2 : height * 0.52;
    const slotWidth = rect ? rect.width : Math.min(width * 0.88, 640);
    const slotHeight = rect ? rect.height : 120;

    this.slotRect = { centerX, centerY, slotWidth, slotHeight };

    // Position and size the soft violet radial aura behind the hero center
    if (this.auraSprite) {
      this.auraSprite.setPosition(width * 0.5, height * 0.52);
      const auraWidth = Math.max(width * 0.85, 620);
      const auraHeight = Math.max(height * 0.78, 460);
      this.auraSprite.setDisplaySize(auraWidth, auraHeight);
    }

    // Fit 4 neon blocks + center gap + flanking sound waves inside the slot
    const maxByWidth = slotWidth / 5.85;
    const maxByHeight = slotHeight * 0.84;
    const blockSize = Phaser.Math.Clamp(Math.min(maxByWidth, maxByHeight), 52, 114);
    const smallGap = blockSize * 0.22;
    const centerGap = blockSize * 0.62;
    const totalBlocksWidth = blockSize * 4 + smallGap * 2 + centerGap;

    const xPositions = [
      centerX - totalBlocksWidth / 2 + blockSize * 0.5,
      centerX - totalBlocksWidth / 2 + blockSize * 1.5 + smallGap,
      centerX + totalBlocksWidth / 2 - blockSize * 1.5 - smallGap,
      centerX + totalBlocksWidth / 2 - blockSize * 0.5
    ];

    this.blocks.forEach((block, i) => {
      block.baseX = xPositions[i];
      block.baseY = centerY;
      block.size = blockSize;
      block.container.setPosition(block.baseX, block.baseY);
      this.drawBlockGraphics(block, blockSize);
    });

    if (this.leftWaves && this.rightWaves) {
      this.leftWaves.setPosition(centerX, centerY);
      this.rightWaves.setPosition(centerX, centerY);
      this.drawSoundWaves(blockSize, totalBlocksWidth);
      const showWaves = width >= 430;
      this.leftWaves.setVisible(showWaves);
      this.rightWaves.setVisible(showWaves);
    }
  }

  handleResize() {
    this.syncLayout();
  }

  /**
   * Triggers a crisp beat pop when a block is tapped or clicked.
   */
  pulseBlock(blockData) {
    blockData.popBoost = 1;
    if (this.reducedMotion) return;

    this.tweens.add({
      targets: blockData,
      popBoost: 0,
      duration: 320,
      ease: 'Cubic.Out'
    });
  }

  /**
   * Called externally when the user clicks START GAME.
   * Plays a synchronized neon pulse wave across all blocks.
   */
  triggerStartPulse() {
    this.blocks.forEach((block, index) => {
      this.time.delayedCall(index * 55, () => {
        this.pulseBlock(block);
      });
    });

    if (this.auraSprite && !this.reducedMotion) {
      this.tweens.add({
        targets: this.auraSprite,
        alpha: 1,
        duration: 180,
        yoyo: true,
        ease: 'Sine.Out'
      });
    }
  }

  update(time, delta) {
    const dt = delta / 1000;
    const { width, height } = this.scale;

    // 1. Update drifting & twinkling star particles
    for (let i = 0; i < this.stars.length; i++) {
      const star = this.stars[i];
      if (!this.reducedMotion) {
        star.sprite.x += star.speedX * dt;
        star.sprite.y += star.speedY * dt;

        if (star.sprite.y < -16) star.sprite.y = height + 16;
        if (star.sprite.x < -16) star.sprite.x = width + 16;
        if (star.sprite.x > width + 16) star.sprite.x = -16;

        const twinkle = 0.65 + 0.35 * Math.sin(time * 0.001 * star.twinkleSpeed + star.twinkleOffset);
        star.sprite.setAlpha(star.baseAlpha * twinkle);
      }
    }

    // 2. Implied beat envelope (112 BPM) with 4-beat step accent
    const beatIndex = Math.floor(time / BEAT_MS);
    const beatProgress = (time % BEAT_MS) / BEAT_MS;
    const beatPulse = this.reducedMotion ? 0 : Math.pow(1 - beatProgress, 2.4);
    const activeStep = beatIndex % this.blocks.length;

    if (beatIndex !== this.lastBeatIndex) {
      this.lastBeatIndex = beatIndex;
    }

    // 3. Soft violet aura breathes subtly with the beat
    if (this.auraSprite) {
      const auraPulse = this.reducedMotion ? 0.85 : 0.76 + 0.24 * beatPulse;
      this.auraSprite.setAlpha(auraPulse);
    }

    // 4. Subtle expanding beat ring behind the neon blocks
    if (this.beatRing && this.slotRect && !this.reducedMotion) {
      this.beatRing.clear();
      const ringAlpha = (1 - beatProgress) * 0.16;
      const ringRadius = this.slotRect.slotHeight * (0.45 + beatProgress * 1.15);
      this.beatRing.lineStyle(2, 0x9b86ff, ringAlpha);
      this.beatRing.strokeCircle(this.slotRect.centerX, this.slotRect.centerY, ringRadius);
    }

    // 5. Floating neon blocks & sound waves pulse visibly to the implied 4-beat rhythm
    this.blocks.forEach((block) => {
      const isStepActive = !this.reducedMotion && block.index === activeStep;
      const stepPulse = isStepActive ? beatPulse : 0;

      const floatY = this.reducedMotion
        ? 0
        : Math.sin(time * 0.002 + block.theme.phase) * 5;
      const beatScale = this.reducedMotion
        ? 1
        : 1 + beatPulse * 0.045 + stepPulse * 0.085;
      const interactiveScale = 1 + block.hoverBoost * 0.06 + block.popBoost * 0.14;

      block.container.y = block.baseY + floatY;
      block.container.setScale(beatScale * interactiveScale);
      block.glowGfx.setAlpha(
        0.65 + beatPulse * 0.35 + stepPulse * 0.85 + block.hoverBoost * 0.4 + block.popBoost * 0.6
      );
      block.emblemGfx.setAlpha(0.8 + stepPulse * 0.2);

      // Expanding neon outline ring on the active beat block to signal timing clearly
      block.pulseRingGfx.clear();
      if (isStepActive) {
        const expand = beatProgress * block.size * 0.28;
        const ringSize = block.size + expand;
        const ringHalf = ringSize / 2;
        const ringRadius = Math.max(10, Math.round(ringSize * 0.17));
        const ringAlpha = Math.pow(1 - beatProgress, 1.5) * 0.72;

        block.pulseRingGfx.lineStyle(2.5, block.theme.stroke, ringAlpha);
        block.pulseRingGfx.strokeRoundedRect(-ringHalf, -ringHalf, ringSize, ringSize, ringRadius);
      }
    });

    if (this.leftWaves && this.rightWaves && !this.reducedMotion) {
      const waveScale = 1 + beatPulse * 0.08;
      const waveAlpha = 0.55 + beatPulse * 0.35;
      this.leftWaves.setScale(waveScale);
      this.rightWaves.setScale(waveScale);
      this.leftWaves.setAlpha(waveAlpha);
      this.rightWaves.setAlpha(waveAlpha);
    }
  }
}
