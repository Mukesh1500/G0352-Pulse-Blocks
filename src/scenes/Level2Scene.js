import { rhythmAudio } from '../audio/RhythmAudio.js';

const BPM = 86;
const BEAT_MS = 60000 / BPM; // ~697.7 ms
const ON_BEAT_WINDOW_MS = 190;
const NEAR_WINDOW_MS = 320;

const MAX_LIVES = 3;
const MAX_STRIKES = 5;

const SEQUENCE_STEPS = [
  { key: 'preview_1', mode: 'preview', targetId: 'switch1', previewBeats: 3, prompt: 'PREVIEW · WATCH SWITCH 1 PULSE ON EVERY BEAT' },
  { key: 'act_switch1', mode: 'act', targetId: 'switch1', prompt: 'STRIKE SWITCH 1 ON THE BEAT TO CHANGE BLOCK 1' },
  { key: 'preview_2', mode: 'preview', targetId: 'block1', previewBeats: 2, prompt: 'PATTERN CHANGED! WATCH BLOCK 1 PULSE EVERY BEAT' },
  { key: 'act_block1', mode: 'act', targetId: 'block1', prompt: 'BREAK BLOCK 1 ON ITS NEW BEAT' },
  { key: 'preview_3', mode: 'preview', targetId: 'switch2', previewBeats: 2, prompt: 'PREVIEW · HIT SWITCH 2 TO SHIFT BLOCK 2 TO EVERY 2ND BEAT' },
  { key: 'act_switch2', mode: 'act', targetId: 'switch2', prompt: 'STRIKE SWITCH 2 ON THE BEAT' },
  { key: 'preview_4', mode: 'preview', targetId: 'block2', previewBeats: 3, prompt: 'PATTERN CHANGED! WATCH BLOCK 2 PULSE EVERY 2ND BEAT' },
  { key: 'act_block2', mode: 'act', targetId: 'block2', prompt: 'FINAL CHALLENGE · BREAK BLOCK 2 ON EVERY 2ND BEAT' }
];

/**
 * Level 2: Switchbeat
 * Builds on Level 1's pulse-matching rules with:
 * - Three-life system and five-strike resource limit (4 required strikes + 1 spare)
 * - Rhythm switches that visibly change affected block pulse patterns
 * - Guided sequence with brief pattern previews
 */
export class Level2Scene extends Phaser.Scene {
  constructor() {
    super({ key: 'Level2Scene' });
    this.reducedMotion = false;
    this.startTime = 0;
    this.lastBeatIndex = -1;
    this.stepIndex = 0;
    this.previewBeatsLeft = 0;
    this.lives = MAX_LIVES;
    this.strikes = MAX_STRIKES;
    this.ended = false;
    this.strikeCooldownUntil = 0;

    this.nodes = {};
    this.tethersGfx = null;
    this.tetherPulse = { active: false, fromX: 0, fromY: 0, toX: 0, toY: 0, color: 0x7cf0ce, progress: 0 };
    this.beatDots = [];
    this.lifeIcons = [];
    this.strikePips = [];
    this.player = null;
    this.floorGfx = null;
    this.bgAura = null;
    this.hud = {};
    this.endOverlay = null;
    this.feedbackTween = null;
  }

  create() {
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.lives = MAX_LIVES;
    this.strikes = MAX_STRIKES;
    this.stepIndex = 0;
    this.previewBeatsLeft = SEQUENCE_STEPS[0].previewBeats;
    this.lastBeatIndex = -1;
    this.ended = false;
    this.strikeCooldownUntil = 0;
    this.startTime = this.time.now + 120;

    this.createAuraTexture();
    this.buildBackground();
    this.buildHud();
    this.buildPlayer();
    this.buildStageNodes();
    this.buildEndOverlay();

    this.layoutScene();
    this.refreshStageState();

    this.scale.on('resize', this.layoutScene, this);
    this.input.keyboard.on('keydown-SPACE', this.handleStrikeInput, this);
    this.input.keyboard.on('keydown-ENTER', this.handleStrikeInput, this);
    this.input.on('pointerdown', this.handlePointerDown, this);

    this.events.once('shutdown', () => {
      this.scale.off('resize', this.layoutScene, this);
      this.input.keyboard.off('keydown-SPACE', this.handleStrikeInput, this);
      this.input.keyboard.off('keydown-ENTER', this.handleStrikeInput, this);
      this.input.off('pointerdown', this.handlePointerDown, this);
    });
  }

  createAuraTexture() {
    if (this.textures.exists('l2-aura')) return;
    const size = 512;
    const tex = this.textures.createCanvas('l2-aura', size, size);
    const ctx = tex.getContext();
    const c = size / 2;
    const grad = ctx.createRadialGradient(c, c, 0, c, c, c);
    grad.addColorStop(0, 'rgba(102, 58, 213, 0.36)');
    grad.addColorStop(0.55, 'rgba(72, 45, 145, 0.14)');
    grad.addColorStop(1, 'rgba(72, 45, 145, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    tex.refresh();
  }

  buildBackground() {
    this.bgAura = this.add.image(0, 0, 'l2-aura').setBlendMode(Phaser.BlendModes.SCREEN).setDepth(0);
    this.floorGfx = this.add.graphics().setDepth(1);
    this.tethersGfx = this.add.graphics().setDepth(3);
  }

  buildHud() {
    const fontDisplay = 'Outfit, system-ui, sans-serif';
    const fontBody = 'Plus Jakarta Sans, system-ui, sans-serif';

    this.hud.titleText = this.add.text(0, 0, 'PULSE BLOCKS', {
      fontFamily: fontDisplay,
      fontSize: '26px',
      fontStyle: '700',
      color: '#f4f0ff'
    }).setOrigin(0.5).setDepth(10);

    this.hud.levelText = this.add.text(0, 0, 'LEVEL 2 · SWITCHBEAT', {
      fontFamily: fontDisplay,
      fontSize: '14px',
      fontStyle: '600',
      color: '#b7abff'
    }).setOrigin(0.5).setDepth(10);

    this.hud.backBtn = this.createTextButton(0, 0, '← TITLE', () => {
      window.dispatchEvent(new CustomEvent('pulseblocks:return-title'));
    });

    const muteLabel = () => (rhythmAudio.isMuted() ? 'SOUND: OFF' : 'SOUND: ON');
    this.hud.muteBtn = this.createTextButton(0, 0, muteLabel(), () => {
      rhythmAudio.unlock();
      rhythmAudio.setMuted(!rhythmAudio.isMuted());
      this.hud.muteBtn.label.setText(muteLabel());
    });

    // Left HUD Card: Lives (3) & Strikes (5)
    this.hud.resourceCard = this.add.graphics().setDepth(9);
    this.hud.livesLabel = this.add.text(0, 0, 'LIVES', {
      fontFamily: fontDisplay,
      fontSize: '12px',
      fontStyle: '700',
      color: '#a8b6e6'
    }).setOrigin(0, 0.5).setDepth(10);

    this.lifeIcons = [0, 1, 2].map(() =>
      this.add.text(0, 0, '♥', {
        fontFamily: fontDisplay,
        fontSize: '20px',
        color: '#ff9ab7'
      }).setOrigin(0.5).setDepth(10)
    );

    this.hud.strikesLabel = this.add.text(0, 0, 'STRIKES', {
      fontFamily: fontDisplay,
      fontSize: '12px',
      fontStyle: '700',
      color: '#a8b6e6'
    }).setOrigin(0, 0.5).setDepth(10);

    this.hud.strikesValue = this.add.text(0, 0, '5 / 5', {
      fontFamily: fontDisplay,
      fontSize: '16px',
      fontStyle: '800',
      color: '#ffe37e'
    }).setOrigin(1, 0.5).setDepth(10);

    this.strikePips = [0, 1, 2, 3, 4].map(() =>
      this.add.rectangle(0, 0, 18, 8, 0xffe37e).setDepth(10)
    );

    // Center Beat Guide Card
    this.hud.beatCard = this.add.graphics().setDepth(9);
    this.hud.beatTitle = this.add.text(0, 0, 'BEAT GUIDE', {
      fontFamily: fontDisplay,
      fontSize: '13px',
      fontStyle: '700',
      color: '#b9c6f0'
    }).setOrigin(0.5).setDepth(10);

    this.beatDots = [0, 1, 2, 3].map(() =>
      this.add.circle(0, 0, 10, 0x566080).setDepth(10)
    );

    // Right HUD Card: Timing Feedback
    this.hud.timingCard = this.add.graphics().setDepth(9);
    this.hud.timingLabel = this.add.text(0, 0, 'TIMING', {
      fontFamily: fontDisplay,
      fontSize: '12px',
      fontStyle: '700',
      color: '#a8b6e6'
    }).setOrigin(0, 0.5).setDepth(10);

    this.hud.timingValue = this.add.text(0, 0, 'READY', {
      fontFamily: fontDisplay,
      fontSize: '20px',
      fontStyle: '800',
      color: '#7cf0ce'
    }).setOrigin(0, 0.5).setDepth(10);

    this.hud.promptText = this.add.text(0, 0, '', {
      fontFamily: fontDisplay,
      fontSize: '16px',
      fontStyle: '700',
      color: '#ffe37e',
      align: 'center'
    }).setOrigin(0.5).setDepth(10);

    this.hud.controlsHint = this.add.text(
      0,
      0,
      'Space / Click / Tap to strike  ·  5 Strikes max  ·  Switches alter block rhythm',
      {
        fontFamily: fontBody,
        fontSize: '14px',
        color: '#9ca8d8',
        align: 'center'
      }
    ).setOrigin(0.5).setDepth(10);

    this.hud.floatingFeedback = this.add.text(0, 0, '', {
      fontFamily: fontDisplay,
      fontSize: '21px',
      fontStyle: '800',
      color: '#7cf0ce'
    }).setOrigin(0.5).setDepth(15).setAlpha(0);
  }

  createTextButton(x, y, text, onClick) {
    const container = this.add.container(x, y).setDepth(12);
    const bg = this.add.graphics();
    const label = this.add.text(0, 0, text, {
      fontFamily: 'Outfit, system-ui, sans-serif',
      fontSize: '12px',
      fontStyle: '700',
      color: '#e8e4ff'
    }).setOrigin(0.5);

    const w = Math.max(102, label.width + 26);
    const h = 34;

    const drawBg = (hovered) => {
      bg.clear();
      bg.fillStyle(hovered ? 0x2c2459 : 0x171d38, 0.92);
      bg.fillRoundedRect(-w / 2, -h / 2, w, h, 10);
      bg.lineStyle(1.5, hovered ? 0xc49aff : 0x52608c, 0.9);
      bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 10);
    };
    drawBg(false);

    container.add([bg, label]);
    container.setSize(w, h);
    container.setInteractive({ useHandCursor: true });

    container.on('pointerover', () => drawBg(true));
    container.on('pointerout', () => drawBg(false));
    container.on('pointerdown', (pointer, localX, localY, event) => {
      if (event && event.stopPropagation) event.stopPropagation();
      onClick();
    });

    return { container, bg, label, width: w, height: h };
  }

  buildPlayer() {
    const container = this.add.container(0, 0).setDepth(6);
    const bodyGfx = this.add.graphics();
    const batonGfx = this.add.graphics();

    bodyGfx.fillStyle(0xffbd69, 1);
    bodyGfx.lineStyle(3.5, 0xfff0c8, 1);
    bodyGfx.fillCircle(0, -46, 26);
    bodyGfx.strokeCircle(0, -46, 26);

    bodyGfx.fillStyle(0x253052, 1);
    bodyGfx.fillEllipse(2, -48, 36, 16);
    bodyGfx.fillStyle(0x18213d, 1);
    bodyGfx.fillCircle(-6, -47, 2.5);
    bodyGfx.fillCircle(8, -47, 2.5);

    bodyGfx.lineStyle(9, 0xffbd69, 1);
    bodyGfx.beginPath();
    bodyGfx.moveTo(0, -20);
    bodyGfx.lineTo(0, 26);
    bodyGfx.moveTo(0, -8);
    bodyGfx.lineTo(-22, 10);
    bodyGfx.moveTo(0, -8);
    bodyGfx.lineTo(24, 4);
    bodyGfx.moveTo(0, 26);
    bodyGfx.lineTo(-18, 52);
    bodyGfx.moveTo(0, 26);
    bodyGfx.lineTo(18, 52);
    bodyGfx.strokePath();

    batonGfx.lineStyle(5, 0xfff1bf, 1);
    batonGfx.beginPath();
    batonGfx.moveTo(22, 4);
    batonGfx.lineTo(66, -12);
    batonGfx.strokePath();

    const label = this.add.text(0, 74, 'PLAYER', {
      fontFamily: 'Outfit, system-ui, sans-serif',
      fontSize: '12px',
      fontStyle: '700',
      color: '#c8d3f5'
    }).setOrigin(0.5);

    container.add([bodyGfx, batonGfx, label]);
    this.player = { container, batonGfx, baseX: 0, baseY: 0, scale: 1 };
  }

  buildStageNodes() {
    const configs = [
      { id: 'switch1', type: 'switch', title: 'SWITCH 1', patternLabel: 'BEAT', cadence: 1, affects: 'block1', stroke: 0xff9ab7, fill: 0x4b2447 },
      { id: 'block1', type: 'block', title: 'BLOCK 1', patternLabel: 'EVERY 2ND', cadence: 2, stroke: 0x6de5ff, fill: 0x214f70 },
      { id: 'switch2', type: 'switch', title: 'SWITCH 2', patternLabel: 'BEAT', cadence: 1, affects: 'block2', stroke: 0xff9ab7, fill: 0x4b2447 },
      { id: 'block2', type: 'block', title: 'BLOCK 2', patternLabel: 'BEAT', cadence: 1, stroke: 0xc09aff, fill: 0x3c2b65 }
    ];

    this.nodes = {};
    configs.forEach((cfg) => {
      const container = this.add.container(0, 0).setDepth(5);
      const ringGfx = this.add.graphics();
      const glowGfx = this.add.graphics();
      const bodyGfx = this.add.graphics();
      const flashGfx = this.add.graphics();
      const emblemGfx = this.add.graphics();

      const label = this.add.text(0, 0, `${cfg.title}\n${cfg.patternLabel}`, {
        fontFamily: 'Outfit, system-ui, sans-serif',
        fontSize: '11px',
        fontStyle: '700',
        color: cfg.type === 'switch' ? '#ffb7cc' : '#a9d8eb',
        align: 'center'
      }).setOrigin(0.5, 0);

      const targetMarker = this.add.triangle(0, 0, -7, -6, 7, -6, 0, 5, 0xffe37e).setAlpha(0);

      container.add([ringGfx, glowGfx, bodyGfx, flashGfx, emblemGfx, label, targetMarker]);

      this.nodes[cfg.id] = {
        ...cfg,
        container,
        ringGfx,
        glowGfx,
        bodyGfx,
        flashGfx,
        emblemGfx,
        label,
        targetMarker,
        done: false,
        activated: false,
        size: 86,
        baseX: 0,
        baseY: 0
      };
    });
  }

  buildEndOverlay() {
    const group = this.add.container(0, 0).setDepth(30).setVisible(false);
    const dimmer = this.add.graphics();
    const card = this.add.graphics();

    const title = this.add.text(0, -52, '', {
      fontFamily: 'Outfit, system-ui, sans-serif',
      fontSize: '32px',
      fontStyle: '800',
      color: '#ffe37e'
    }).setOrigin(0.5);

    const subtitle = this.add.text(0, -8, '', {
      fontFamily: 'Plus Jakarta Sans, system-ui, sans-serif',
      fontSize: '15px',
      fontStyle: '500',
      color: '#e4e0ff',
      align: 'center'
    }).setOrigin(0.5);

    const retryBtn = this.createTextButton(-76, 54, 'TRY AGAIN', () => {
      this.scene.restart();
    });

    const titleBtn = this.createTextButton(76, 54, 'BACK TO TITLE', () => {
      window.dispatchEvent(new CustomEvent('pulseblocks:return-title'));
    });

    group.add([dimmer, card, title, subtitle, retryBtn.container, titleBtn.container]);
    this.endOverlay = { group, dimmer, card, title, subtitle, retryBtn, titleBtn };
  }

  drawNodeVisuals(node, size) {
    const half = size / 2;
    const stroke = node.activated ? 0x7cf0ce : node.stroke;
    const fill = node.activated ? 0x184c47 : node.fill;

    node.glowGfx.clear();
    node.bodyGfx.clear();
    node.flashGfx.clear();
    node.emblemGfx.clear();

    if (node.type === 'switch') {
      // Diamond switch pad
      const r = half * 0.92;
      const pts = [
        { x: 0, y: -r },
        { x: r, y: 0 },
        { x: 0, y: r },
        { x: -r, y: 0 }
      ];
      node.glowGfx.lineStyle(Math.max(8, size * 0.13), stroke, 0.22);
      node.glowGfx.strokePoints(pts, true);

      node.bodyGfx.fillStyle(fill, 0.96);
      node.bodyGfx.fillPoints(pts, true);
      node.bodyGfx.lineStyle(3.5, stroke, 1);
      node.bodyGfx.strokePoints(pts, true);

      node.flashGfx.fillStyle(0xffe37e, 0.38);
      node.flashGfx.fillPoints(pts, true);
      node.flashGfx.lineStyle(4, 0xfff6cf, 1);
      node.flashGfx.strokePoints(pts, true);
      node.flashGfx.setAlpha(0);

      // Inner power symbol
      node.emblemGfx.lineStyle(3, 0xfff0f5, 0.9);
      node.emblemGfx.strokeCircle(0, 0, size * 0.16);
      node.emblemGfx.beginPath();
      node.emblemGfx.moveTo(0, -size * 0.24);
      node.emblemGfx.lineTo(0, -size * 0.08);
      node.emblemGfx.strokePath();
    } else {
      const radius = Math.max(10, Math.round(size * 0.15));
      node.glowGfx.lineStyle(Math.max(8, size * 0.14), stroke, 0.18);
      node.glowGfx.strokeRoundedRect(-half, -half, size, size, radius);

      node.bodyGfx.fillStyle(fill, 0.96);
      node.bodyGfx.fillRoundedRect(-half, -half, size, size, radius);
      node.bodyGfx.lineStyle(3.5, stroke, 1);
      node.bodyGfx.strokeRoundedRect(-half, -half, size, size, radius);

      node.flashGfx.fillStyle(0xffe37e, 0.36);
      node.flashGfx.fillRoundedRect(-half, -half, size, size, radius);
      node.flashGfx.lineStyle(4.5, 0xfff6cf, 1);
      node.flashGfx.strokeRoundedRect(-half, -half, size, size, radius);
      node.flashGfx.setAlpha(0);

      if (node.cadence === 2) {
        node.emblemGfx.lineStyle(3.2, 0xdecaff, 0.9);
        node.emblemGfx.strokeCircle(0, 0, size * 0.23);
      } else {
        const arm = size * 0.3;
        const diag = arm * 0.68;
        node.emblemGfx.lineStyle(2.8, 0xa3f4ff, 0.85);
        node.emblemGfx.beginPath();
        node.emblemGfx.moveTo(0, -arm);
        node.emblemGfx.lineTo(0, arm);
        node.emblemGfx.moveTo(-arm, 0);
        node.emblemGfx.lineTo(arm, 0);
        node.emblemGfx.moveTo(-diag * 0.72, -diag);
        node.emblemGfx.lineTo(diag * 0.72, diag);
        node.emblemGfx.moveTo(diag * 0.72, -diag);
        node.emblemGfx.lineTo(-diag * 0.72, diag);
        node.emblemGfx.strokePath();
      }
    }

    node.label.setText(`${node.title}\n${node.patternLabel}`);
    node.label.setPosition(0, half + 12);
    node.targetMarker.setPosition(0, -half - 16);
  }

  drawTethers() {
    this.tethersGfx.clear();
    const pairs = [
      ['switch1', 'block1'],
      ['switch2', 'block2']
    ];

    pairs.forEach(([swId, blkId]) => {
      const sw = this.nodes[swId];
      const blk = this.nodes[blkId];
      if (!sw || !blk) return;

      const color = sw.activated ? 0x7cf0ce : 0x6876a8;
      const alpha = sw.activated ? 0.85 : 0.45;
      this.tethersGfx.lineStyle(sw.activated ? 3 : 2, color, alpha);
      this.tethersGfx.beginPath();
      this.tethersGfx.moveTo(sw.baseX, sw.baseY);
      this.tethersGfx.lineTo(blk.baseX, blk.baseY);
      this.tethersGfx.strokePath();
    });

    if (this.tetherPulse.active && !this.reducedMotion) {
      const px = Phaser.Math.Linear(this.tetherPulse.fromX, this.tetherPulse.toX, this.tetherPulse.progress);
      const py = Phaser.Math.Linear(this.tetherPulse.fromY, this.tetherPulse.toY, this.tetherPulse.progress);
      this.tethersGfx.fillStyle(this.tetherPulse.color, 1);
      this.tethersGfx.fillCircle(px, py, 8);
    }
  }

  layoutScene() {
    const { width, height } = this.scale;
    const compact = width < 720;

    this.bgAura.setPosition(width * 0.5, height * 0.42);
    this.bgAura.setDisplaySize(Math.max(width * 0.75, 520), Math.max(height * 0.65, 420));

    const floorY = Math.round(height * 0.74);
    this.floorGfx.clear();
    this.floorGfx.fillStyle(0x141833, 0.92);
    this.floorGfx.fillRect(0, floorY, width, height - floorY);
    this.floorGfx.lineStyle(2.5, 0x59658e, 0.85);
    this.floorGfx.beginPath();
    this.floorGfx.moveTo(0, floorY);
    this.floorGfx.lineTo(width, floorY);
    this.floorGfx.strokePath();

    this.floorGfx.lineStyle(1, 0x28304f, 0.9);
    const stepY = Math.max(26, (height - floorY) / 3);
    for (let y = floorY + stepY; y < height; y += stepY) {
      this.floorGfx.beginPath();
      this.floorGfx.moveTo(0, y);
      this.floorGfx.lineTo(width, y);
      this.floorGfx.strokePath();
    }

    // Header
    this.hud.titleText.setPosition(width / 2, compact ? 26 : 34).setFontSize(compact ? '20px' : '26px');
    this.hud.levelText.setPosition(width / 2, compact ? 50 : 62).setFontSize(compact ? '12px' : '14px');
    this.hud.backBtn.container.setPosition(Math.max(62, width * 0.065), compact ? 28 : 36);
    this.hud.muteBtn.container.setPosition(Math.min(width - 62, width * 0.935), compact ? 28 : 36);

    // Beat Guide
    const beatCardW = Math.min(width * 0.4, 320);
    const beatCardH = compact ? 70 : 84;
    const beatCardX = width / 2 - beatCardW / 2;
    const beatCardY = compact ? 72 : 86;

    this.hud.beatCard.clear();
    this.hud.beatCard.fillStyle(0x171d38, 0.92);
    this.hud.beatCard.fillRoundedRect(beatCardX, beatCardY, beatCardW, beatCardH, 16);
    this.hud.beatCard.lineStyle(1.5, 0x6876a8, 0.9);
    this.hud.beatCard.strokeRoundedRect(beatCardX, beatCardY, beatCardW, beatCardH, 16);

    this.hud.beatTitle.setPosition(width / 2, beatCardY + 20);
    const dotSpacing = Math.min(46, beatCardW * 0.16);
    this.beatDots.forEach((dot, i) => {
      dot.setPosition(width / 2 + (i - 1.5) * dotSpacing, beatCardY + (compact ? 47 : 55));
    });

    this.hud.promptText
      .setPosition(width / 2, beatCardY + beatCardH + (compact ? 22 : 28))
      .setFontSize(compact ? '12.5px' : '15.5px')
      .setWordWrapWidth(width * 0.88);

    // Left Resource Card (Lives + Strikes)
    const sideCardW = compact ? Math.min(148, width * 0.31) : Math.min(220, width * 0.21);
    const sideCardH = compact ? 76 : 86;
    const sideY = compact ? beatCardY + beatCardH + 46 : beatCardY + 4;
    const leftCardX = Math.max(14, width * 0.04);
    const rightCardX = width - sideCardW - Math.max(14, width * 0.04);

    this.hud.resourceCard.clear();
    this.hud.resourceCard.fillStyle(0x171d38, 0.9);
    this.hud.resourceCard.fillRoundedRect(leftCardX, sideY, sideCardW, sideCardH, 14);
    this.hud.resourceCard.lineStyle(1.2, 0x46547c, 0.9);
    this.hud.resourceCard.strokeRoundedRect(leftCardX, sideY, sideCardW, sideCardH, 14);

    this.hud.livesLabel.setPosition(leftCardX + 14, sideY + 20);
    this.lifeIcons.forEach((icon, i) => {
      icon.setPosition(leftCardX + sideCardW - 18 - (2 - i) * 20, sideY + 20);
    });

    this.hud.strikesLabel.setPosition(leftCardX + 14, sideY + 48);
    this.hud.strikesValue.setPosition(leftCardX + sideCardW - 14, sideY + 48);

    const pipW = (sideCardW - 28 - 16) / 5;
    this.strikePips.forEach((pip, i) => {
      pip.setSize(pipW, 7);
      pip.setPosition(leftCardX + 14 + pipW / 2 + i * (pipW + 4), sideY + sideCardH - 15);
    });

    // Right Timing Card
    this.hud.timingCard.clear();
    this.hud.timingCard.fillStyle(0x171d38, 0.9);
    this.hud.timingCard.fillRoundedRect(rightCardX, sideY, sideCardW, sideCardH, 14);
    this.hud.timingCard.lineStyle(1.2, 0x46547c, 0.9);
    this.hud.timingCard.strokeRoundedRect(rightCardX, sideY, sideCardW, sideCardH, 14);
    this.hud.timingLabel.setPosition(rightCardX + 16, sideY + 24);
    this.hud.timingValue.setPosition(rightCardX + 16, sideY + 56).setFontSize(compact ? '15px' : '19px');

    // Player & Stage Nodes
    const stageY = floorY - (compact ? 72 : 92);
    const playerX = compact ? width * 0.13 : width * 0.17;
    const playerScale = compact ? 0.7 : Phaser.Math.Clamp(width / 1200, 0.78, 1.02);

    this.player.baseX = playerX;
    this.player.baseY = stageY + 12;
    this.player.scale = playerScale;
    this.player.container.setPosition(this.player.baseX, this.player.baseY).setScale(playerScale);

    const rowLeft = playerX + (compact ? 64 : 128);
    const rowRight = width - (compact ? 22 : 68);
    const availW = Math.max(220, rowRight - rowLeft);
    const nodeSize = Phaser.Math.Clamp((availW - 72) / 4.9, 46, 102);
    const gap = Math.max(14, nodeSize * 0.28);
    const totalW = nodeSize * 4 + gap * 3;
    const startX = rowLeft + Math.max(0, (availW - totalW) / 2) + nodeSize / 2;

    const order = ['switch1', 'block1', 'switch2', 'block2'];
    order.forEach((id, i) => {
      const node = this.nodes[id];
      node.size = nodeSize;
      node.baseX = startX + i * (nodeSize + gap);
      node.baseY = stageY;
      node.container.setPosition(node.baseX, node.baseY);
      this.drawNodeVisuals(node, nodeSize);
    });

    this.drawTethers();

    this.hud.controlsHint
      .setPosition(width / 2, height - Math.max(22, (height - floorY) * 0.28))
      .setFontSize(compact ? '11.5px' : '14px')
      .setWordWrapWidth(width * 0.9);

    if (this.endOverlay) {
      const { group, dimmer, card } = this.endOverlay;
      group.setPosition(width / 2, height / 2);
      dimmer.clear();
      dimmer.fillStyle(0x070814, 0.76);
      dimmer.fillRect(-width / 2, -height / 2, width, height);

      const cw = Math.min(width * 0.88, 430);
      const ch = 220;
      card.clear();
      card.fillStyle(0x161433, 0.97);
      card.fillRoundedRect(-cw / 2, -ch / 2, cw, ch, 22);
      card.lineStyle(2, 0xc49aff, 0.85);
      card.strokeRoundedRect(-cw / 2, -ch / 2, cw, ch, 22);
    }
  }

  refreshStageState() {
    // Update Lives & Strikes HUD
    this.lifeIcons.forEach((icon, i) => {
      icon.setColor(i < this.lives ? '#ff9ab7' : '#3d385c');
    });

    this.hud.strikesValue.setText(`${this.strikes} / ${MAX_STRIKES}`);
    this.hud.strikesValue.setColor(this.strikes <= 1 ? '#ff9ab7' : '#ffe37e');
    this.strikePips.forEach((pip, i) => {
      pip.setFillStyle(i < this.strikes ? 0xffe37e : 0x353b59);
    });

    const step = SEQUENCE_STEPS[this.stepIndex];
    const activeId = step ? step.targetId : null;

    Object.values(this.nodes).forEach((node) => {
      if (node.done && node.type === 'block') {
        node.container.setAlpha(0.18);
        node.targetMarker.setAlpha(0);
        return;
      }
      if (node.activated && node.type === 'switch') {
        node.container.setAlpha(0.65);
        node.targetMarker.setAlpha(0);
        return;
      }

      const isTarget = node.id === activeId && !this.ended;
      node.container.setAlpha(isTarget ? 1 : 0.5);
      node.targetMarker.setAlpha(isTarget && step.mode === 'act' ? 1 : 0);
    });

    if (step && !this.ended) {
      this.hud.promptText.setText(step.prompt);
      this.hud.promptText.setColor(step.mode === 'preview' ? '#ffe37e' : '#7cf0ce');
    }

    this.drawTethers();
  }

  handlePointerDown(pointer) {
    if (pointer.button !== 0 && pointer.pointerType === 'mouse') return;
    this.handleStrikeInput();
  }

  handleStrikeInput() {
    if (this.ended) return;
    if (this.time.now < this.strikeCooldownUntil) return;
    this.strikeCooldownUntil = this.time.now + 140;

    rhythmAudio.unlock();

    const step = SEQUENCE_STEPS[this.stepIndex];
    if (!step) return;

    if (step.mode === 'preview') {
      this.showTimingFeedback('WATCH PREVIEW', '#ffe37e', step.targetId);
      return;
    }

    this.animatePlayerStrike();
    this.strikes = Math.max(0, this.strikes - 1);

    const target = this.nodes[step.targetId];
    const elapsed = this.time.now - this.startTime;
    const beatPeriod = BEAT_MS * target.cadence;
    const nearestFlashIndex = Math.round(elapsed / beatPeriod);
    const nearestFlashTime = nearestFlashIndex * beatPeriod;
    const deltaMs = elapsed - nearestFlashTime;
    const absDelta = Math.abs(deltaMs);

    if (absDelta <= ON_BEAT_WINDOW_MS) {
      this.handleSuccessfulHit(target);
      return;
    }

    // Mistimed strike costs 1 life
    this.lives = Math.max(0, this.lives - 1);
    rhythmAudio.playMiss();

    let feedbackMsg = target.cadence > 1 ? 'WAIT FOR GLOW' : 'MISSED BEAT';
    if (deltaMs < -ON_BEAT_WINDOW_MS && deltaMs >= -NEAR_WINDOW_MS) {
      feedbackMsg = 'EARLY';
    } else if (deltaMs > ON_BEAT_WINDOW_MS && deltaMs <= NEAR_WINDOW_MS) {
      feedbackMsg = 'LATE';
    }

    this.showTimingFeedback(feedbackMsg, '#ff9ab7', target.id);
    this.refreshStageState();

    if (this.lives <= 0) {
      this.endLevel(false, 'OUT OF LIVES');
    } else if (this.strikes <= 0) {
      this.endLevel(false, 'OUT OF STRIKES');
    }
  }

  handleSuccessfulHit(target) {
    if (target.type === 'switch') {
      target.activated = true;
      target.done = true;
      target.patternLabel = 'ACTIVE';
      this.drawNodeVisuals(target, target.size);

      const affected = this.nodes[target.affects];
      if (affected) {
        if (affected.id === 'block1') {
          affected.cadence = 1;
          affected.patternLabel = 'EVERY BEAT';
        } else if (affected.id === 'block2') {
          affected.cadence = 2;
          affected.patternLabel = 'EVERY 2ND';
        }
        this.drawNodeVisuals(affected, affected.size);
        this.triggerTetherEffect(target, affected);
      }

      rhythmAudio.playSwitch();
      this.showTimingFeedback('PATTERN CHANGED', '#7cf0ce', affected ? affected.id : target.id);
    } else {
      target.done = true;
      this.spawnShatterParticles(target);
      rhythmAudio.playBreak(target.id === 'block1' ? 1 : 3);
      this.showTimingFeedback('ON BEAT', '#7cf0ce', target.id);
    }

    this.advanceSequence();
  }

  triggerTetherEffect(fromNode, toNode) {
    if (this.reducedMotion) {
      this.drawTethers();
      return;
    }

    this.tetherPulse = {
      active: true,
      fromX: fromNode.baseX,
      fromY: fromNode.baseY,
      toX: toNode.baseX,
      toY: toNode.baseY,
      color: 0x7cf0ce,
      progress: 0
    };

    this.tweens.add({
      targets: this.tetherPulse,
      progress: 1,
      duration: 320,
      ease: 'Cubic.Out',
      onUpdate: () => this.drawTethers(),
      onComplete: () => {
        this.tetherPulse.active = false;
        this.drawTethers();
      }
    });
  }

  advanceSequence() {
    this.stepIndex += 1;

    if (this.stepIndex >= SEQUENCE_STEPS.length) {
      this.refreshStageState();
      this.endLevel(true, 'PULSE MATCHED!');
      return;
    }

    // If out of strikes before finishing the remaining required actions, eliminate
    if (this.strikes <= 0) {
      this.refreshStageState();
      this.endLevel(false, 'OUT OF STRIKES');
      return;
    }

    const nextStep = SEQUENCE_STEPS[this.stepIndex];
    if (nextStep.mode === 'preview') {
      this.previewBeatsLeft = nextStep.previewBeats;
    }

    this.refreshStageState();
  }

  spawnShatterParticles(target) {
    if (this.reducedMotion) return;
    const shardCount = 10;
    for (let i = 0; i < shardCount; i++) {
      const angle = (Math.PI * 2 * i) / shardCount + Phaser.Math.FloatBetween(-0.2, 0.2);
      const dist = Phaser.Math.FloatBetween(34, 80);
      const shard = this.add.rectangle(
        target.baseX,
        target.baseY,
        Phaser.Math.Between(7, 12),
        Phaser.Math.Between(7, 12),
        target.stroke
      ).setDepth(8);

      this.tweens.add({
        targets: shard,
        x: target.baseX + Math.cos(angle) * dist,
        y: target.baseY + Math.sin(angle) * dist,
        angle: Phaser.Math.Between(-180, 180),
        alpha: 0,
        scale: 0.2,
        duration: 360,
        ease: 'Cubic.Out',
        onComplete: () => shard.destroy()
      });
    }
  }

  animatePlayerStrike() {
    if (this.reducedMotion) return;
    this.tweens.killTweensOf(this.player.container);
    this.tweens.killTweensOf(this.player.batonGfx);

    this.tweens.add({
      targets: this.player.container,
      x: this.player.baseX + 20 * this.player.scale,
      duration: 85,
      yoyo: true,
      ease: 'Cubic.Out'
    });

    this.tweens.add({
      targets: this.player.batonGfx,
      angle: 28,
      duration: 85,
      yoyo: true,
      ease: 'Cubic.Out'
    });
  }

  showTimingFeedback(label, color, nodeId) {
    this.hud.timingValue.setText(label).setColor(color);

    const node = nodeId ? this.nodes[nodeId] : null;
    const fxX = node ? node.baseX : this.scale.width / 2;
    const fxY = node ? node.baseY - node.size * 0.85 : this.scale.height * 0.45;

    if (this.feedbackTween) this.feedbackTween.stop();

    this.hud.floatingFeedback
      .setText(label)
      .setColor(color)
      .setPosition(fxX, fxY)
      .setAlpha(1);

    if (this.reducedMotion) {
      this.time.delayedCall(650, () => {
        if (this.hud.floatingFeedback) this.hud.floatingFeedback.setAlpha(0);
      });
      return;
    }

    this.feedbackTween = this.tweens.add({
      targets: this.hud.floatingFeedback,
      y: fxY - 24,
      alpha: 0,
      duration: 640,
      ease: 'Cubic.Out'
    });
  }

  endLevel(won, heading) {
    this.ended = true;
    if (won) {
      rhythmAudio.playVictory();
      this.hud.promptText.setText('SWITCHBEAT COMPLETE!').setColor('#7cf0ce');
      this.endOverlay.title.setText('PULSE MATCHED!').setColor('#ffe37e');
      this.endOverlay.subtitle.setText(`Level 2 Complete · ${this.strikes} strike${this.strikes === 1 ? '' : 's'} remaining`);
    } else {
      this.hud.promptText.setText('ELIMINATED — TRY AGAIN').setColor('#ff9ab7');
      this.endOverlay.title.setText(heading).setColor('#ff9ab7');
      this.endOverlay.subtitle.setText('Keep your strikes on the beat to clear Switchbeat.');
    }

    this.endOverlay.group.setVisible(true);
  }

  update(time) {
    if (time < this.startTime) return;

    const elapsed = time - this.startTime;
    const beatIndex = Math.floor(elapsed / BEAT_MS);
    const beatProgress = (elapsed % BEAT_MS) / BEAT_MS;
    const beatInBar = beatIndex % 4;

    const step = SEQUENCE_STEPS[this.stepIndex];
    const target = step ? this.nodes[step.targetId] : null;
    const targetCadence = target ? target.cadence : 1;
    const isFlashBeat = beatIndex % targetCadence === 0;

    if (beatIndex !== this.lastBeatIndex) {
      this.lastBeatIndex = beatIndex;

      if (!this.ended) {
        rhythmAudio.playBeat(isFlashBeat, beatInBar === 0);

        if (step && step.mode === 'preview') {
          this.previewBeatsLeft -= 1;
          if (this.previewBeatsLeft <= 0) {
            this.stepIndex += 1;
            this.refreshStageState();
          }
        }
      }
    }

    this.beatDots.forEach((dot, i) => {
      const isCurrent = i === beatInBar && !this.ended;
      if (isCurrent) {
        dot.setFillStyle(isFlashBeat ? 0xf7d66b : 0x8998c9);
        dot.setRadius(this.reducedMotion ? 12 : 12 + (1 - beatProgress) * 5);
      } else {
        dot.setFillStyle(0x566080);
        dot.setRadius(9);
      }
    });

    if (this.player && !this.reducedMotion && !this.ended) {
      const bob = Math.sin(beatProgress * Math.PI) * -4;
      this.player.container.y = this.player.baseY + bob;
    }

    Object.values(this.nodes).forEach((node) => {
      node.ringGfx.clear();
      if (node.done && node.type === 'block') return;

      const isCurrent = target && node.id === target.id && !this.ended;
      if (!isCurrent) {
        node.flashGfx.setAlpha(0);
        node.container.setScale(1);
        return;
      }

      if (isFlashBeat) {
        const pulse = Math.pow(1 - beatProgress, 2.2);
        node.flashGfx.setAlpha(pulse * 0.95);
        node.container.setScale(this.reducedMotion ? 1 : 1 + pulse * 0.11);

        if (!this.reducedMotion) {
          const expand = beatProgress * node.size * 0.32;
          const ringSize = node.size + expand;
          const half = ringSize / 2;
          const rad = Math.max(10, Math.round(ringSize * 0.14));
          node.ringGfx.lineStyle(3, 0xffe37e, (1 - beatProgress) * 0.85);
          if (node.type === 'switch') {
            node.ringGfx.strokePoints([
              { x: 0, y: -half },
              { x: half, y: 0 },
              { x: 0, y: half },
              { x: -half, y: 0 }
            ], true);
          } else {
            node.ringGfx.strokeRoundedRect(-half, -half, ringSize, ringSize, rad);
          }
        }
      } else {
        node.flashGfx.setAlpha(0);
        node.container.setScale(1);
      }
    });
  }
}
