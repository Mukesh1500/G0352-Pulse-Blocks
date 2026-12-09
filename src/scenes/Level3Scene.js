import { rhythmAudio } from '../audio/RhythmAudio.js';

const BPM = 80;
const BEAT_MS = 60000 / BPM;
const ON_BEAT_WINDOW_MS = 145;
const NEAR_WINDOW_MS = 280;
const LEVEL_TIME_MS = 60000;
const BAR_BEATS = 4;
const PULSE_WINDOW_BEATS = 0.34;

const BLOCK_DEFS = [
  { id: 0, label: 'SYNCOPATED', pattern: [0, 1.5, 2.5], fill: 0x214f70, stroke: 0x6de5ff, motif: 'star' },
  { id: 1, label: 'OFFBEAT', pattern: [0.5, 1.5, 3], fill: 0x3c2b65, stroke: 0xc09aff, motif: 'ring' },
  { id: 2, label: 'DOUBLE HIT', pattern: [0, 0.5, 2.5, 3.5], fill: 0x214f70, stroke: 0x6de5ff, motif: 'star' },
  { id: 3, label: 'SHIFTED', pattern: [1, 2.5], fill: 0x3c2b65, stroke: 0xc09aff, motif: 'ring' },
  { id: 4, label: 'FINAL MIX', pattern: [0.5, 1.5, 2, 3.5], fill: 0x53334c, stroke: 0xff9ab7, motif: 'star' }
];

/**
 * Level 3: Beat Rush
 * A 30-second challenge with syncopated and offbeat block patterns.
 */
export class Level3Scene extends Phaser.Scene {
  constructor() {
    super({ key: 'Level3Scene' });
    this.reducedMotion = false;
    this.startTime = 0;
    this.lastBeatIndex = -1;
    this.currentTargetIndex = 0;
    this.lives = 3;
    this.lastPatternCue = '';
    this.timerStarted = false;
    this.timerDeadline = 0;
    this.phase = 'observe'; // 'observe' | 'play' | 'complete' | 'eliminated'
    this.observeBeatsRemaining = 2;

    this.blocks = [];
    this.beatDots = [];
    this.player = null;
    this.floorGfx = null;
    this.bgAura = null;
    this.hud = {};
    this.completionGroup = null;
    this.feedbackTween = null;
    this.strikeCooldownUntil = 0;
  }

  create() {
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.currentTargetIndex = 0;
    this.lives = 3;
    this.timerStarted = false;
    this.timerDeadline = 0;
    this.phase = 'observe';
    this.observeBeatsRemaining = 2;
    this.lastBeatIndex = -1;
    this.strikeCooldownUntil = 0;
    this.lastPatternCue = '';
    this.startTime = this.time.now + 120;

    this.createAuraTexture();
    this.buildBackground();
    this.buildHud();
    this.buildPlayer();
    this.buildBlocks();
    this.buildCompletionOverlay();

    this.layoutScene();
    this.refreshTargetVisuals();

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
    if (this.textures.exists('l3-aura')) return;
    const size = 512;
    const tex = this.textures.createCanvas('l3-aura', size, size);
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
    this.bgAura = this.add.image(0, 0, 'l3-aura').setBlendMode(Phaser.BlendModes.SCREEN).setDepth(0);
    this.floorGfx = this.add.graphics().setDepth(1);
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

    this.hud.levelText = this.add.text(0, 0, 'LEVEL 3 · BEAT RUSH', {
      fontFamily: fontDisplay,
      fontSize: '14px',
      fontStyle: '600',
      color: '#b7abff'
    }).setOrigin(0.5).setDepth(10);

    // Top-left Back to Title button
    this.hud.backBtn = this.createTextButton(0, 0, '← TITLE', () => {
      window.dispatchEvent(new CustomEvent('pulseblocks:return-title'));
    });

    // Top-right Audio toggle button
    const muteLabel = () => (rhythmAudio.isMuted() ? 'SOUND: OFF' : 'SOUND: ON');
    this.hud.muteBtn = this.createTextButton(0, 0, muteLabel(), () => {
      rhythmAudio.unlock();
      rhythmAudio.setMuted(!rhythmAudio.isMuted());
      this.hud.muteBtn.label.setText(muteLabel());
    });

    // Left HUD Card: Blocks Remaining
    this.hud.blocksCard = this.add.graphics().setDepth(9);
    this.hud.blocksLabel = this.add.text(0, 0, 'BLOCKS', {
      fontFamily: fontDisplay,
      fontSize: '13px',
      fontStyle: '700',
      color: '#a8b6e6'
    }).setOrigin(0, 0.5).setDepth(10);

    this.hud.blocksValue = this.add.text(0, 0, '4 / 4', {
      fontFamily: fontDisplay,
      fontSize: '24px',
      fontStyle: '800',
      color: '#ffffff'
    }).setOrigin(0, 0.5).setDepth(10);

    this.hud.livesLabel = this.add.text(0, 0, 'LIVES', {
      fontFamily: fontDisplay,
      fontSize: '11px',
      fontStyle: '700',
      color: '#a8b6e6'
    }).setOrigin(0, 0.5).setDepth(10);

    this.hud.livesValue = this.add.text(0, 0, '♥  ♥  ♥', {
      fontFamily: fontDisplay,
      fontSize: '16px',
      fontStyle: '800',
      color: '#ff789b'
    }).setOrigin(0, 0.5).setDepth(10);

    // Right HUD Card: Timing Feedback
    this.hud.timingCard = this.add.graphics().setDepth(9);
    this.hud.timingLabel = this.add.text(0, 0, 'TIMING', {
      fontFamily: fontDisplay,
      fontSize: '13px',
      fontStyle: '700',
      color: '#a8b6e6'
    }).setOrigin(0, 0.5).setDepth(10);

    this.hud.timingValue = this.add.text(0, 0, 'READY', {
      fontFamily: fontDisplay,
      fontSize: '22px',
      fontStyle: '800',
      color: '#7cf0ce'
    }).setOrigin(0, 0.5).setDepth(10);

    this.hud.timerLabel = this.add.text(0, 0, 'TIME', {
      fontFamily: fontDisplay,
      fontSize: '11px',
      fontStyle: '700',
      color: '#a8b6e6'
    }).setOrigin(0, 0.5).setDepth(10);

    this.hud.timerValue = this.add.text(0, 0, '60.0s', {
      fontFamily: fontDisplay,
      fontSize: '17px',
      fontStyle: '800',
      color: '#ffe37e'
    }).setOrigin(1, 0.5).setDepth(10);

    // Center Beat Guide Card
    this.hud.beatCard = this.add.graphics().setDepth(9);
    this.hud.beatTitle = this.add.text(0, 0, 'BEAT GUIDE', {
      fontFamily: fontDisplay,
      fontSize: '13px',
      fontStyle: '700',
      color: '#b9c6f0'
    }).setOrigin(0.5).setDepth(10);

    this.beatDots = [0, 1, 2, 3, 4, 5, 6, 7].map(() => {
      const dot = this.add.circle(0, 0, 7, 0x566080).setDepth(10);
      return dot;
    });

    this.hud.promptText = this.add.text(0, 0, 'WATCH THE RHYTHM · OFFBEAT STRIKES ARE COMING', {
      fontFamily: fontDisplay,
      fontSize: '16px',
      fontStyle: '700',
      color: '#ffe37e',
      align: 'center'
    }).setOrigin(0.5).setDepth(10);

    this.hud.controlsHint = this.add.text(
      0,
      0,
      'Space / Click / Tap to strike  ·  Follow the syncopated patterns  ·  30 seconds',
      {
        fontFamily: fontBody,
        fontSize: '14px',
        color: '#9ca8d8',
        align: 'center'
      }
    ).setOrigin(0.5).setDepth(10);

    this.hud.floatingFeedback = this.add.text(0, 0, '', {
      fontFamily: fontDisplay,
      fontSize: '22px',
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

    const w = Math.max(96, label.width + 24);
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

    // Draw player character inspired by level-1-concept.svg
    bodyGfx.fillStyle(0xffbd69, 1);
    bodyGfx.lineStyle(3.5, 0xfff0c8, 1);
    bodyGfx.fillCircle(0, -46, 26);
    bodyGfx.strokeCircle(0, -46, 26);

    // Visor & eyes
    bodyGfx.fillStyle(0x253052, 1);
    bodyGfx.fillEllipse(2, -48, 36, 16);
    bodyGfx.fillStyle(0x18213d, 1);
    bodyGfx.fillCircle(-6, -47, 2.5);
    bodyGfx.fillCircle(8, -47, 2.5);

    // Torso & limbs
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

    // Strike baton
    batonGfx.lineStyle(5, 0xfff1bf, 1);
    batonGfx.beginPath();
    batonGfx.moveTo(22, 4);
    batonGfx.lineTo(66, -12);
    batonGfx.strokePath();
    batonGfx.setPosition(0, 0);

    const label = this.add.text(0, 74, 'PLAYER', {
      fontFamily: 'Outfit, system-ui, sans-serif',
      fontSize: '12px',
      fontStyle: '700',
      color: '#c8d3f5'
    }).setOrigin(0.5);

    container.add([bodyGfx, batonGfx, label]);

    this.player = {
      container,
      batonGfx,
      baseX: 0,
      baseY: 0,
      scale: 1
    };
  }

  buildBlocks() {
    this.blocks = BLOCK_DEFS.map((def, index) => {
      const container = this.add.container(0, 0).setDepth(5);
      const ringGfx = this.add.graphics();
      const glowGfx = this.add.graphics();
      const bodyGfx = this.add.graphics();
      const flashGfx = this.add.graphics();
      const emblemGfx = this.add.graphics();

      const label = this.add.text(0, 0, def.label, {
        fontFamily: 'Outfit, system-ui, sans-serif',
        fontSize: '12px',
        fontStyle: '700',
        color: def.id === 3 ? '#d8c5ff' : '#a9d8eb'
      }).setOrigin(0.5);

      const targetMarker = this.add.triangle(0, 0, -7, -6, 7, -6, 0, 5, 0xffe37e).setAlpha(0);

      container.add([ringGfx, glowGfx, bodyGfx, flashGfx, emblemGfx, label, targetMarker]);

      return {
        index,
        def,
        container,
        ringGfx,
        glowGfx,
        bodyGfx,
        flashGfx,
        emblemGfx,
        label,
        targetMarker,
        broken: false,
        size: 92,
        baseX: 0,
        baseY: 0,
        flashAlpha: 0
      };
    });
  }

  buildCompletionOverlay() {
    const group = this.add.container(0, 0).setDepth(30).setVisible(false);

    const dimmer = this.add.graphics();
    const card = this.add.graphics();
    const title = this.add.text(0, -48, 'PULSE MATCHED!', {
      fontFamily: 'Outfit, system-ui, sans-serif',
      fontSize: '34px',
      fontStyle: '800',
      color: '#ffe37e'
    }).setOrigin(0.5);

    const subtitle = this.add.text(0, -6, 'Level 3: Beat Rush Complete', {
      fontFamily: 'Plus Jakarta Sans, system-ui, sans-serif',
      fontSize: '16px',
      fontStyle: '500',
      color: '#e4e0ff'
    }).setOrigin(0.5);

    const replayBtn = this.createTextButton(-72, 52, 'PLAY AGAIN', () => {
      this.scene.restart();
    });

    const titleBtn = this.createTextButton(72, 52, 'BACK TO TITLE', () => {
      window.dispatchEvent(new CustomEvent('pulseblocks:return-title'));
    });

    group.add([dimmer, card, title, subtitle, replayBtn.container, titleBtn.container]);

    this.completionGroup = { group, dimmer, card, title, subtitle, replayBtn, titleBtn };
  }

  drawBlockVisuals(block, size) {
    const half = size / 2;
    const radius = Math.max(10, Math.round(size * 0.14));
    const { fill, stroke, motif } = block.def;

    block.glowGfx.clear();
    block.glowGfx.lineStyle(Math.max(8, size * 0.14), stroke, 0.18);
    block.glowGfx.strokeRoundedRect(-half, -half, size, size, radius);

    block.bodyGfx.clear();
    block.bodyGfx.fillStyle(fill, 0.96);
    block.bodyGfx.fillRoundedRect(-half, -half, size, size, radius);
    block.bodyGfx.lineStyle(3.5, stroke, 1);
    block.bodyGfx.strokeRoundedRect(-half, -half, size, size, radius);

    block.flashGfx.clear();
    block.flashGfx.fillStyle(0xffe37e, 0.36);
    block.flashGfx.fillRoundedRect(-half, -half, size, size, radius);
    block.flashGfx.lineStyle(4.5, 0xfff6cf, 1);
    block.flashGfx.strokeRoundedRect(-half, -half, size, size, radius);
    block.flashGfx.setAlpha(0);

    block.emblemGfx.clear();
    if (motif === 'ring') {
      block.emblemGfx.lineStyle(3.5, 0xdecaff, 0.9);
      block.emblemGfx.strokeCircle(0, 0, size * 0.24);
    } else {
      const arm = size * 0.32;
      const diag = arm * 0.68;
      block.emblemGfx.lineStyle(2.8, 0xa3f4ff, 0.85);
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
    }

    block.label.setPosition(0, half + 18);
    block.targetMarker.setPosition(0, -half - 16);
  }

  layoutScene() {
    const { width, height } = this.scale;
    const compact = width < 720;

    // Aura & floor perspective grid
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

    this.hud.backBtn.container.setPosition(Math.max(60, width * 0.06), compact ? 28 : 36);
    this.hud.muteBtn.container.setPosition(Math.min(width - 60, width * 0.94), compact ? 28 : 36);

    // Beat Guide center card
    const beatCardW = Math.min(width * 0.44, 340);
    const beatCardH = compact ? 74 : 88;
    const beatCardX = width / 2 - beatCardW / 2;
    const beatCardY = compact ? 74 : 88;

    this.hud.beatCard.clear();
    this.hud.beatCard.fillStyle(0x171d38, 0.92);
    this.hud.beatCard.fillRoundedRect(beatCardX, beatCardY, beatCardW, beatCardH, 16);
    this.hud.beatCard.lineStyle(1.5, 0x6876a8, 0.9);
    this.hud.beatCard.strokeRoundedRect(beatCardX, beatCardY, beatCardW, beatCardH, 16);

    this.hud.beatTitle.setText('BEAT + OFFBEAT GUIDE').setFontSize(compact ? '10px' : '13px');
    this.hud.beatTitle.setPosition(width / 2, beatCardY + 20);
    const dotSpacing = Math.min(24, beatCardW * 0.075);
    this.beatDots.forEach((dot, i) => {
      dot.setPosition(width / 2 + (i - 3.5) * dotSpacing, beatCardY + (compact ? 48 : 56));
    });

    this.hud.promptText
      .setPosition(width / 2, beatCardY + beatCardH + (compact ? 22 : 28))
      .setFontSize(compact ? '13px' : '16px')
      .setWordWrapWidth(width * 0.88);

    // Side HUD Cards (Blocks Remaining & Timing Feedback)
    const sideCardW = compact ? Math.min(130, width * 0.25) : Math.min(210, width * 0.19);
    const sideCardH = compact ? 86 : 96;
    const sideY = compact ? beatCardY + beatCardH + 46 : beatCardY + 6;
    const leftCardX = Math.max(16, width * 0.045);
    const rightCardX = width - sideCardW - Math.max(16, width * 0.045);

    this.hud.blocksCard.clear();
    this.hud.blocksCard.fillStyle(0x171d38, 0.9);
    this.hud.blocksCard.fillRoundedRect(leftCardX, sideY, sideCardW, sideCardH, 14);
    this.hud.blocksCard.lineStyle(1.2, 0x46547c, 0.9);
    this.hud.blocksCard.strokeRoundedRect(leftCardX, sideY, sideCardW, sideCardH, 14);
    this.hud.blocksLabel.setPosition(leftCardX + 14, sideY + 16);
    this.hud.blocksValue.setPosition(leftCardX + 14, sideY + 42).setFontSize(compact ? '18px' : '22px');
    this.hud.livesLabel.setPosition(leftCardX + 14, sideY + sideCardH - 15);
    this.hud.livesValue
      .setPosition(leftCardX + (compact ? 56 : 66), sideY + sideCardH - 15)
      .setFontSize(compact ? '12px' : '15px');

    this.hud.timingCard.clear();
    this.hud.timingCard.fillStyle(0x171d38, 0.9);
    this.hud.timingCard.fillRoundedRect(rightCardX, sideY, sideCardW, sideCardH, 14);
    this.hud.timingCard.lineStyle(1.2, 0x46547c, 0.9);
    this.hud.timingCard.strokeRoundedRect(rightCardX, sideY, sideCardW, sideCardH, 14);
    this.hud.timingLabel.setPosition(rightCardX + 14, sideY + 18);
    this.hud.timingValue
      .setPosition(rightCardX + 14, sideY + 43)
      .setFontSize(compact ? '12px' : '16px');
    this.hud.timerLabel.setPosition(rightCardX + 14, sideY + sideCardH - 15);
    this.hud.timerValue
      .setPosition(rightCardX + sideCardW - 14, sideY + sideCardH - 15)
      .setFontSize(compact ? '14px' : '17px');

    // Player & Blocks Row
    const stageY = floorY - (compact ? 74 : 94);
    const playerX = compact ? width * 0.14 : width * 0.18;
    const playerScale = compact ? 0.72 : Phaser.Math.Clamp(width / 1200, 0.78, 1.05);

    this.player.baseX = playerX;
    this.player.baseY = stageY + 12;
    this.player.scale = playerScale;
    this.player.container.setPosition(this.player.baseX, this.player.baseY).setScale(playerScale);

    const blocksAreaLeft = playerX + (compact ? 68 : 130);
    const blocksAreaRight = width - (compact ? 24 : 70);
    const availableW = Math.max(220, blocksAreaRight - blocksAreaLeft);
    const blockSize = Phaser.Math.Clamp((availableW - 32) / 6, 30, 94);
    const gap = Math.max(8, blockSize * 0.18);
    const totalRowW = blockSize * 5 + gap * 4;
    const startX = blocksAreaLeft + Math.max(0, (availableW - totalRowW) / 2) + blockSize / 2;

    this.blocks.forEach((block, i) => {
      block.size = blockSize;
      block.baseX = startX + i * (blockSize + gap);
      block.baseY = stageY;
      block.container.setPosition(block.baseX, block.baseY);
      this.drawBlockVisuals(block, blockSize);
    });

    this.hud.controlsHint
      .setPosition(width / 2, height - Math.max(22, (height - floorY) * 0.28))
      .setFontSize(compact ? '12px' : '14px')
      .setWordWrapWidth(width * 0.9);

    // Completion Overlay Layout
    if (this.completionGroup) {
      const { group, dimmer, card } = this.completionGroup;
      group.setPosition(width / 2, height / 2);
      dimmer.clear();
      dimmer.fillStyle(0x070814, 0.72);
      dimmer.fillRect(-width / 2, -height / 2, width, height);

      const cw = Math.min(width * 0.88, 420);
      const ch = 210;
      card.clear();
      card.fillStyle(0x161433, 0.97);
      card.fillRoundedRect(-cw / 2, -ch / 2, cw, ch, 22);
      card.lineStyle(2, 0xffe37e, 0.85);
      card.strokeRoundedRect(-cw / 2, -ch / 2, cw, ch, 22);
    }
  }

  refreshTargetVisuals() {
    const remaining = this.blocks.filter((b) => !b.broken).length;
    this.hud.blocksValue.setText(`${remaining} / ${this.blocks.length}`);
    this.hud.livesValue
      .setText(Array.from({ length: 3 }, (_, index) => index < this.lives ? '♥' : '♡').join('  '))
      .setColor(this.lives > 1 ? '#ff789b' : '#ff4f72');

    this.blocks.forEach((block, i) => {
      if (block.broken) {
        block.container.setAlpha(0.18);
        block.targetMarker.setAlpha(0);
        return;
      }

      const isCurrent = i === this.currentTargetIndex;
      block.container.setAlpha(isCurrent ? 1 : 0.48);
      block.targetMarker.setAlpha(isCurrent ? 1 : 0);
    });

    if (this.phase === 'complete' || this.phase === 'eliminated') return;

    const target = this.blocks[this.currentTargetIndex];
    if (this.phase === 'observe') {
      this.hud.promptText.setText('WATCH THE RHYTHM · OFFBEAT STRIKES ARE COMING').setColor('#ffe37e');
    } else if (target) {
      this.hud.promptText
        .setText(`BLOCK ${this.currentTargetIndex + 1} · ${target.def.label} PATTERN`)
        .setColor(this.currentTargetIndex >= 3 ? '#ffb2c6' : '#6de5ff');
    }
  }

  handlePointerDown(pointer) {
    if (pointer.button !== 0 && pointer.pointerType === 'mouse') return;
    this.handleStrikeInput();
  }

  getPatternTiming(pattern, elapsedMs) {
    const beatPosition = elapsedMs / BEAT_MS;
    const barIndex = Math.floor(beatPosition / BAR_BEATS);
    let nearestBeat = 0;
    let nearestDistance = Infinity;

    for (let bar = barIndex - 1; bar <= barIndex + 1; bar += 1) {
      for (const beatInBar of pattern) {
        const candidate = bar * BAR_BEATS + beatInBar;
        const distance = Math.abs(beatPosition - candidate);
        if (distance < nearestDistance) {
          nearestDistance = distance;
          nearestBeat = candidate;
        }
      }
    }

    return {
      nearestBeat,
      deltaMs: (beatPosition - nearestBeat) * BEAT_MS,
      distanceBeats: nearestDistance
    };
  }

  handleStrikeInput() {
    if (this.phase === 'complete' || this.phase === 'eliminated' || this.phase === 'timeout') return;
    if (this.time.now < this.strikeCooldownUntil) return;
    this.strikeCooldownUntil = this.time.now + 140;

    rhythmAudio.unlock();
    this.animatePlayerStrike();

    if (this.phase === 'observe') {
      this.registerMiss('WAIT FOR FLASH', '#ffe37e');
      return;
    }

    const target = this.blocks[this.currentTargetIndex];
    if (!target || target.broken) return;

    const elapsed = this.time.now - this.startTime;
    const { deltaMs } = this.getPatternTiming(target.def.pattern, elapsed);
    const absDelta = Math.abs(deltaMs);

    if (absDelta <= ON_BEAT_WINDOW_MS) {
      this.breakTargetBlock(target);
      this.showTimingFeedback('ON BEAT', '#7cf0ce');
      rhythmAudio.playBreak(target.index);
    } else if (deltaMs < -ON_BEAT_WINDOW_MS && deltaMs >= -NEAR_WINDOW_MS) {
      this.registerMiss('EARLY', '#ffe37e');
    } else if (deltaMs > ON_BEAT_WINDOW_MS && deltaMs <= NEAR_WINDOW_MS) {
      this.registerMiss('LATE', '#ff9ab7');
    } else {
      const msg = target.def.pattern.some((beat) => beat % 1 !== 0) ? 'WAIT FOR GLOW' : 'MISSED BEAT';
      this.registerMiss(msg, '#ff9ab7');
    }
  }

  registerMiss(label, color) {
    this.lives = Math.max(0, this.lives - 1);
    this.refreshTargetVisuals();
    // The heart meter already shows remaining lives; keep timing copy short
    // so it stays inside the narrow HUD card at every viewport size.
    this.showTimingFeedback(label, color);
    rhythmAudio.playMiss();

    if (this.lives === 0) {
      this.eliminatePlayer();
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

  showTimingFeedback(label, color) {
    this.hud.timingValue.setText(label).setColor(color);

    const target = this.blocks[this.currentTargetIndex];
    const fxX = target ? target.baseX : this.scale.width / 2;
    const fxY = target ? target.baseY - target.size * 0.82 : this.scale.height * 0.45;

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
      duration: 620,
      ease: 'Cubic.Out'
    });
  }

  breakTargetBlock(target) {
    target.broken = true;
    target.ringGfx.clear();
    target.flashGfx.setAlpha(0);

    if (!this.reducedMotion) {
      // Neon shatter burst particles
      const shardCount = 10;
      for (let i = 0; i < shardCount; i++) {
        const angle = (Math.PI * 2 * i) / shardCount + Phaser.Math.FloatBetween(-0.2, 0.2);
        const dist = Phaser.Math.FloatBetween(36, 86);
        const shard = this.add.rectangle(
          target.baseX,
          target.baseY,
          Phaser.Math.Between(7, 13),
          Phaser.Math.Between(7, 13),
          target.def.stroke
        ).setDepth(8);

        this.tweens.add({
          targets: shard,
          x: target.baseX + Math.cos(angle) * dist,
          y: target.baseY + Math.sin(angle) * dist,
          angle: Phaser.Math.Between(-180, 180),
          alpha: 0,
          scale: 0.2,
          duration: 380,
          ease: 'Cubic.Out',
          onComplete: () => shard.destroy()
        });
      }
    }

    this.currentTargetIndex += 1;

    if (this.currentTargetIndex >= this.blocks.length) {
      this.completeLevel();
    } else {
      this.refreshTargetVisuals();
    }
  }

  completeLevel() {
    this.phase = 'complete';
    this.refreshTargetVisuals();
    this.hud.promptText.setText('ALL BLOCKS SHATTERED ON BEAT!').setColor('#7cf0ce');
    rhythmAudio.playVictory();

    if (this.completionGroup) {
      this.completionGroup.title.setText('PULSE MATCHED!').setColor('#ffe37e');
      this.completionGroup.subtitle.setText('Level 3: Beat Rush Complete');
      this.completionGroup.replayBtn.label.setText('PLAY AGAIN');
      this.completionGroup.group.setVisible(true);
    }
  }

  eliminatePlayer() {
    this.phase = 'eliminated';
    this.hud.promptText.setText('OUT OF LIVES · TRY AGAIN').setColor('#ff789b');

    if (this.completionGroup) {
      this.completionGroup.title.setText('ELIMINATED').setColor('#ff789b');
      this.completionGroup.subtitle.setText('The rhythm got away. You used all 3 lives.');
      this.completionGroup.replayBtn.label.setText('TRY AGAIN');
      this.completionGroup.group.setVisible(true);
    }
  }

  timeOutLevel() {
    if (this.phase === 'complete' || this.phase === 'eliminated' || this.phase === 'timeout') return;
    this.phase = 'timeout';
    this.hud.promptText.setText('TIME UP · THE BEAT GOT AWAY').setColor('#ff789b');

    if (this.completionGroup) {
      this.completionGroup.title.setText("TIME'S UP!").setColor('#ff789b');
      this.completionGroup.subtitle.setText('One minute passed before the final block fell.');
      this.completionGroup.replayBtn.label.setText('TRY AGAIN');
      this.completionGroup.group.setVisible(true);
    }
    rhythmAudio.playMiss();
  }

  update(time) {
    if (time < this.startTime) return;

    if (this.timerStarted && this.phase !== 'complete' && this.phase !== 'eliminated' && this.phase !== 'timeout') {
      const remainingMs = Math.max(0, this.timerDeadline - time);
      this.hud.timerValue.setText(`${(remainingMs / 1000).toFixed(1)}s`);
      this.hud.timerValue.setColor(remainingMs <= 10000 ? '#ff789b' : '#ffe37e');
      if (remainingMs <= 0) {
        this.timeOutLevel();
        return;
      }
    }

    const elapsed = time - this.startTime;
    const beatIndex = Math.floor(elapsed / BEAT_MS);
    const beatProgress = (elapsed % BEAT_MS) / BEAT_MS;
    const beatInBar = beatIndex % 4;

    const target = this.blocks[this.currentTargetIndex];
    const patternTiming = target ? this.getPatternTiming(target.def.pattern, elapsed) : null;
    const pulse = patternTiming
      ? Math.max(0, 1 - patternTiming.distanceBeats / PULSE_WINDOW_BEATS)
      : 0;
    const isFlashBeat = pulse > 0.2;

    // Add an audible accent for syncopated half-beat hits in the active pattern.
    if (target && patternTiming && Math.abs(patternTiming.deltaMs) < 28 && patternTiming.nearestBeat % 1 !== 0) {
      const cueKey = `${target.index}:${patternTiming.nearestBeat}`;
      if (cueKey !== this.lastPatternCue) {
        this.lastPatternCue = cueKey;
        rhythmAudio.playBeat(true, false);
      }
    }

    // Trigger audio & observation progression on each new beat
    if (beatIndex !== this.lastBeatIndex) {
      this.lastBeatIndex = beatIndex;

      if (this.phase !== 'complete' && this.phase !== 'eliminated' && this.phase !== 'timeout') {
        rhythmAudio.playBeat(isFlashBeat, beatInBar === 0);

        if (this.phase === 'observe') {
          this.observeBeatsRemaining -= 1;
          if (this.observeBeatsRemaining <= 0) {
            this.phase = 'play';
            this.timerStarted = true;
            this.timerDeadline = time + LEVEL_TIME_MS;
            this.hud.timerValue.setText('60.0s').setColor('#ffe37e');
            this.refreshTargetVisuals();
          }
        }
      }
    }

    // Update 8-step Beat + Offbeat Guide
    const activeBeatDot = Math.floor((elapsed / BEAT_MS) * 2) % 8;
    this.beatDots.forEach((dot, i) => {
      const isCurrentDot = i === activeBeatDot && this.phase !== 'complete' && this.phase !== 'eliminated' && this.phase !== 'timeout';
      if (isCurrentDot) {
        dot.setFillStyle(isFlashBeat ? 0xf7d66b : 0x8998c9);
        dot.setRadius(this.reducedMotion ? 8 : 8 + (1 - (beatProgress * 2 % 1)) * 3);
      } else {
        dot.setFillStyle(0x566080);
        dot.setRadius(6);
      }
    });

    // Gentle beat bob on player character
    if (this.player && !this.reducedMotion && this.phase !== 'complete' && this.phase !== 'eliminated' && this.phase !== 'timeout') {
      const bob = Math.sin(beatProgress * Math.PI) * -4;
      this.player.container.y = this.player.baseY + bob;
    }

    // Update active target block's pulse & flash ring
    this.blocks.forEach((block, i) => {
      if (block.broken) return;

      const isCurrent = i === this.currentTargetIndex && this.phase !== 'complete' && this.phase !== 'eliminated' && this.phase !== 'timeout';
      block.ringGfx.clear();

      if (!isCurrent) {
        block.flashGfx.setAlpha(0);
        block.container.setScale(1);
        return;
      }

      if (isFlashBeat) {
        const pulseStrength = Math.pow(pulse, 1.7);
        block.flashGfx.setAlpha(pulseStrength * 0.95);
        block.container.setScale(this.reducedMotion ? 1 : 1 + pulseStrength * 0.11);

        if (!this.reducedMotion) {
          const expand = (1 - pulseStrength) * block.size * 0.32;
          const ringSize = block.size + expand;
          const half = ringSize / 2;
          const rad = Math.max(10, Math.round(ringSize * 0.14));
          block.ringGfx.lineStyle(3, 0xffe37e, pulseStrength * 0.85);
          block.ringGfx.strokeRoundedRect(-half, -half, ringSize, ringSize, rad);
        }
      } else {
        block.flashGfx.setAlpha(0);
        block.container.setScale(1);
      }
    });
  }
}
