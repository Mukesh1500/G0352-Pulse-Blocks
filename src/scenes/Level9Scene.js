import { rhythmAudio } from '../audio/RhythmAudio.js';

const BPM = 80;
const BEAT_MS = 60000 / BPM; // 750 ms
const EIGHTH_MS = BEAT_MS / 2; // 375 ms
const BAR_BEATS = 4;
const BAR_MS = BEAT_MS * BAR_BEATS; // 3000 ms

const ON_BEAT_WINDOW_MS = 145;
const NEAR_WINDOW_MS = 280;
const LEVEL_TIME_MS = 60000;
const MAX_LIVES = 3;

const ECHO_COLOR = 0xd980ff;

const LANE_COLORS = {
  A: { fill: 0x214f70, stroke: 0x6de5ff, text: '#6de5ff', bg: 0x162544 },
  B: { fill: 0x3c2b65, stroke: 0xc09aff, text: '#d8c5ff', bg: 0x231a45 }
};

const SHIFTED_PALETTE = { fill: 0x164a4d, stroke: 0x7cf0ce, text: '#7cf0ce' };

const BLOCK_CONFIGS = [
  { id: 'A1', lane: 'A', label: 'STEADY', pattern: [0, 1, 2, 3], echoDelay: null, motif: 'star' },
  { id: 'A2', lane: 'A', label: 'HALF-TIME', pattern: [0, 2], echoDelay: null, motif: 'star' },
  { id: 'A3', lane: 'A', label: 'OFFBEAT', pattern: [0.5, 2.5], echoDelay: null, motif: 'star' },
  { id: 'A4', lane: 'A', label: 'STEADY', pattern: [0, 1, 2, 3], echoDelay: null, motif: 'star' },
  { id: 'B1', lane: 'B', label: 'STEADY', pattern: [0, 2], echoDelay: null, motif: 'ring' },
  { id: 'B2', lane: 'B', label: 'HALF-TIME', pattern: [0, 2], echoDelay: null, motif: 'ring' },
  { id: 'B3', lane: 'B', label: 'REAL + ECHO', pattern: [1, 3], echoDelay: 0.5, motif: 'ring' }
];

const RELAY_CHAINS = [
  {
    id: 1,
    steps: [
      {
        blockId: 'A1',
        watchBeats: 0,
        previewBeats: 3,
        shiftTo: null,
        previewPrompt: 'RELAY 1 · PREVIEW A1 STEADY BEAT',
        playPrompt: 'STRIKE A1 TO PASS RELAY PULSE TO A2'
      },
      {
        blockId: 'A2',
        watchBeats: 0,
        previewBeats: 3,
        shiftTo: null,
        previewPrompt: 'PULSE PASSED TO A2! PREVIEW HALF-TIME',
        playPrompt: 'STRIKE A2 ON BEATS 1 & 3'
      }
    ]
  },
  {
    id: 2,
    steps: [
      {
        blockId: 'B1',
        watchBeats: 0,
        previewBeats: 3,
        shiftTo: null,
        previewPrompt: 'RELAY 2 · PREVIEW B1 STEADY BEAT',
        playPrompt: 'PASS PULSE FROM LANE B TO LANE A'
      },
      {
        blockId: 'A3',
        watchBeats: 0,
        previewBeats: 3,
        shiftTo: null,
        previewPrompt: 'PULSE IN LANE A! PREVIEW A3 OFFBEAT',
        playPrompt: 'STRIKE A3 ON THE OFFBEATS'
      }
    ]
  },
  {
    id: 3,
    steps: [
      {
        blockId: 'B2',
        watchBeats: 0,
        previewBeats: 3,
        shiftTo: null,
        previewPrompt: 'FINAL RELAY · PREVIEW B2 (1/3)',
        playPrompt: 'PASS PULSE TO LANE A (A4)'
      },
      {
        blockId: 'A4',
        watchBeats: 2,
        previewBeats: 4,
        shiftTo: { label: 'SHIFTED OFFBEAT', pattern: [0.5, 2.5], palette: SHIFTED_PALETTE },
        watchPrompt: 'PULSE AT A4 · PATTERN SHIFT INCOMING',
        previewPrompt: 'PATTERN CHANGED! PREVIEW A4 OFFBEAT (2/3)',
        playPrompt: 'STRIKE A4 OFFBEAT TO PASS TO B3'
      },
      {
        blockId: 'B3',
        watchBeats: 0,
        previewBeats: 4,
        shiftTo: null,
        previewPrompt: 'FINAL TARGET B3 · GOLD = REAL · PURPLE = ECHO',
        playPrompt: 'FINAL PASS · HIT B3 GOLD PULSE ONLY'
      }
    ]
  }
];

/**
 * Level 9: Pulse Relay
 * Two-lane 80 BPM / 60s / 3-life challenge where the player passes a glowing
 * relay orb across targets and lanes; mistimed hits send the orb back to the
 * start of the current relay chain.
 */
export class Level9Scene extends Phaser.Scene {
  constructor() {
    super({ key: 'Level9Scene' });
    this.reducedMotion = false;
    this.startTime = 0;
    this.timerDeadline = 0;
    this.lastEighthIndex = -1;
    this.chainIndex = 0;
    this.chainStepIndex = 0;
    this.mode = 'preview'; // 'watch_old' | 'preview' | 'play' | 'complete' | 'eliminated'
    this.beatsRemaining = 0;
    this.lives = MAX_LIVES;
    this.strikeCooldownUntil = 0;

    this.blocks = {};
    this.lanes = {};
    this.pathGfx = null;
    this.relayOrb = null;
    this.player = null;
    this.bgAura = null;
    this.floorGfx = null;
    this.hud = {};
    this.lifeIcons = [];
    this.endOverlay = null;
    this.feedbackTween = null;
  }

  create() {
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.lives = MAX_LIVES;
    this.chainIndex = 0;
    this.chainStepIndex = 0;
    this.lastEighthIndex = -1;
    this.strikeCooldownUntil = 0;
    this.startTime = this.time.now + 120;
    this.timerDeadline = this.startTime + LEVEL_TIME_MS;

    this.createAuraTexture();
    this.buildBackground();
    this.buildHud();
    this.buildLanes();
    this.buildPlayer();
    this.buildBlocks();
    this.buildRelayOrb();
    this.buildEndOverlay();

    this.enterStep(0, 0);
    this.layoutScene();
    this.refreshStageState();

    this.scale.on('resize', this.layoutScene, this);
    this.input.keyboard.on('keydown-SPACE', this.handleKeyboardStrike, this);
    this.input.keyboard.on('keydown-ENTER', this.handleKeyboardStrike, this);
    this.input.on('pointerdown', this.handlePointerDown, this);

    this.events.once('shutdown', () => {
      this.scale.off('resize', this.layoutScene, this);
      this.input.keyboard.off('keydown-SPACE', this.handleKeyboardStrike, this);
      this.input.keyboard.off('keydown-ENTER', this.handleKeyboardStrike, this);
      this.input.off('pointerdown', this.handlePointerDown, this);
    });
  }

  createAuraTexture() {
    if (this.textures.exists('l9-aura')) return;
    const size = 512;
    const tex = this.textures.createCanvas('l9-aura', size, size);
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
    this.bgAura = this.add.image(0, 0, 'l9-aura').setBlendMode(Phaser.BlendModes.SCREEN).setDepth(0);
    this.floorGfx = this.add.graphics().setDepth(1);
    this.pathGfx = this.add.graphics().setDepth(3);
  }

  buildHud() {
    const fontDisplay = 'Outfit, system-ui, sans-serif';
    const fontBody = 'Plus Jakarta Sans, system-ui, sans-serif';

    this.hud.titleText = this.add.text(0, 0, 'PULSE BLOCKS', {
      fontFamily: fontDisplay,
      fontSize: '24px',
      fontStyle: '700',
      color: '#f4f0ff'
    }).setOrigin(0.5).setDepth(10);

    this.hud.levelText = this.add.text(0, 0, 'LEVEL 9 · PULSE RELAY', {
      fontFamily: fontDisplay,
      fontSize: '13px',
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

    // Left Card: Timer + Lives
    this.hud.leftCard = this.add.graphics().setDepth(9);
    this.hud.timeLabel = this.add.text(0, 0, 'TIME', {
      fontFamily: fontDisplay,
      fontSize: '11px',
      fontStyle: '700',
      color: '#a8b6e6'
    }).setOrigin(0, 0.5).setDepth(10);

    this.hud.timeValue = this.add.text(0, 0, '60s', {
      fontFamily: fontDisplay,
      fontSize: '20px',
      fontStyle: '800',
      color: '#ffffff'
    }).setOrigin(1, 0.5).setDepth(10);

    this.hud.livesLabel = this.add.text(0, 0, 'LIVES', {
      fontFamily: fontDisplay,
      fontSize: '11px',
      fontStyle: '700',
      color: '#a8b6e6'
    }).setOrigin(0, 0.5).setDepth(10);

    this.lifeIcons = [0, 1, 2].map(() =>
      this.add.text(0, 0, '♥', {
        fontFamily: fontDisplay,
        fontSize: '19px',
        color: '#ff9ab7'
      }).setOrigin(0.5).setDepth(10)
    );

    // Center Card: Relay Status (Lane, Current Target, Next Target, Progress) + Prompt
    this.hud.centerCard = this.add.graphics().setDepth(9);
    this.hud.relayStatusText = this.add.text(0, 0, 'LANE A · NOW: A1 -> NEXT: A2 · RELAY 1 (0/2)', {
      fontFamily: fontDisplay,
      fontSize: '11.5px',
      fontStyle: '800',
      color: '#6de5ff'
    }).setOrigin(0.5).setDepth(10);

    this.hud.promptText = this.add.text(0, 0, '', {
      fontFamily: fontDisplay,
      fontSize: '13px',
      fontStyle: '700',
      color: '#ffe37e',
      align: 'center'
    }).setOrigin(0.5).setDepth(10);

    // Right Card: Timing Feedback
    this.hud.rightCard = this.add.graphics().setDepth(9);
    this.hud.timingLabel = this.add.text(0, 0, 'TIMING', {
      fontFamily: fontDisplay,
      fontSize: '11px',
      fontStyle: '700',
      color: '#a8b6e6'
    }).setOrigin(0, 0.5).setDepth(10);

    this.hud.timingValue = this.add.text(0, 0, 'READY', {
      fontFamily: fontDisplay,
      fontSize: '17px',
      fontStyle: '800',
      color: '#7cf0ce'
    }).setOrigin(0, 0.5).setDepth(10);

    this.hud.controlsHint = this.add.text(
      0,
      0,
      'Space / Click / Tap  ·  Pass the glowing orb along the relay  ·  Ignore purple echoes',
      {
        fontFamily: fontBody,
        fontSize: '12.5px',
        color: '#9ca8d8',
        align: 'center'
      }
    ).setOrigin(0.5).setDepth(10);

    this.hud.floatingFeedback = this.add.text(0, 0, '', {
      fontFamily: fontDisplay,
      fontSize: '20px',
      fontStyle: '800',
      color: '#7cf0ce'
    }).setOrigin(0.5).setDepth(16).setAlpha(0);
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

  buildLanes() {
    this.lanes = {};
    ['A', 'B'].forEach((laneKey) => {
      const palette = LANE_COLORS[laneKey];
      const boxGfx = this.add.graphics().setDepth(2);
      const titleText = this.add.text(0, 0, `LANE ${laneKey}`, {
        fontFamily: 'Outfit, system-ui, sans-serif',
        fontSize: '14px',
        fontStyle: '800',
        color: palette.text
      }).setOrigin(0, 0.5).setDepth(4);

      const statusBadge = this.add.text(0, 0, 'ACTIVE', {
        fontFamily: 'Outfit, system-ui, sans-serif',
        fontSize: '11px',
        fontStyle: '800',
        color: '#18142c',
        backgroundColor: palette.text,
        padding: { x: 8, y: 3 }
      }).setOrigin(0, 0.5).setDepth(4);

      const beatDots = [0, 1, 2, 3].map(() =>
        this.add.circle(0, 0, 7, 0x4b5578).setDepth(4)
      );

      this.lanes[laneKey] = {
        key: laneKey,
        palette,
        boxGfx,
        titleText,
        statusBadge,
        beatDots,
        rect: { x: 0, y: 0, w: 400, h: 120 }
      };
    });
  }

  buildPlayer() {
    const container = this.add.container(0, 0).setDepth(7);
    const bodyGfx = this.add.graphics();
    const batonGfx = this.add.graphics();

    bodyGfx.fillStyle(0xffbd69, 1);
    bodyGfx.lineStyle(3.5, 0xfff0c8, 1);
    bodyGfx.fillCircle(0, -44, 24);
    bodyGfx.strokeCircle(0, -44, 24);

    bodyGfx.fillStyle(0x253052, 1);
    bodyGfx.fillEllipse(2, -46, 34, 15);
    bodyGfx.fillStyle(0x18213d, 1);
    bodyGfx.fillCircle(-6, -45, 2.5);
    bodyGfx.fillCircle(8, -45, 2.5);

    bodyGfx.lineStyle(8.5, 0xffbd69, 1);
    bodyGfx.beginPath();
    bodyGfx.moveTo(0, -20);
    bodyGfx.lineTo(0, 24);
    bodyGfx.moveTo(0, -8);
    bodyGfx.lineTo(-20, 10);
    bodyGfx.moveTo(0, -8);
    bodyGfx.lineTo(22, 4);
    bodyGfx.moveTo(0, 24);
    bodyGfx.lineTo(-16, 48);
    bodyGfx.moveTo(0, 24);
    bodyGfx.lineTo(16, 48);
    bodyGfx.strokePath();

    batonGfx.lineStyle(4.5, 0xfff1bf, 1);
    batonGfx.beginPath();
    batonGfx.moveTo(20, 4);
    batonGfx.lineTo(60, -10);
    batonGfx.strokePath();

    container.add([bodyGfx, batonGfx]);
    this.player = { container, batonGfx, baseX: 0, baseY: 0, scale: 1 };
  }

  buildBlocks() {
    this.blocks = {};
    BLOCK_CONFIGS.forEach((cfg) => {
      const palette = LANE_COLORS[cfg.lane];
      const container = this.add.container(0, 0).setDepth(6);
      const ringGfx = this.add.graphics();
      const echoGfx = this.add.graphics();
      const glowGfx = this.add.graphics();
      const bodyGfx = this.add.graphics();
      const flashGfx = this.add.graphics();
      const emblemGfx = this.add.graphics();

      const label = this.add.text(0, 0, `${cfg.id}\n${cfg.label}`, {
        fontFamily: 'Outfit, system-ui, sans-serif',
        fontSize: '9.5px',
        fontStyle: '700',
        color: palette.text,
        align: 'center'
      }).setOrigin(0.5, 0);

      const nextBadge = this.add.text(0, 0, 'NEXT', {
        fontFamily: 'Outfit, system-ui, sans-serif',
        fontSize: '9.5px',
        fontStyle: '800',
        color: '#18142c',
        backgroundColor: '#7cf0ce',
        padding: { x: 5, y: 1.5 }
      }).setOrigin(0.5).setAlpha(0);

      const echoTag = this.add.text(0, 0, 'ECHO', {
        fontFamily: 'Outfit, system-ui, sans-serif',
        fontSize: '9.5px',
        fontStyle: '800',
        color: '#e8b3ff',
        backgroundColor: '#2d1847',
        padding: { x: 5, y: 2 }
      }).setOrigin(0.5).setAlpha(0);

      const targetMarker = this.add.triangle(0, 0, -6, -5, 6, -5, 0, 4, 0xffe37e).setAlpha(0);

      container.add([
        ringGfx,
        echoGfx,
        glowGfx,
        bodyGfx,
        flashGfx,
        emblemGfx,
        label,
        nextBadge,
        echoTag,
        targetMarker
      ]);

      this.blocks[cfg.id] = {
        ...cfg,
        basePalette: { ...palette },
        activePalette: { fill: palette.fill, stroke: palette.stroke, text: palette.text },
        labelText: cfg.label,
        initialPattern: [...cfg.pattern],
        container,
        ringGfx,
        echoGfx,
        glowGfx,
        bodyGfx,
        flashGfx,
        emblemGfx,
        label,
        nextBadge,
        echoTag,
        targetMarker,
        passed: false,
        size: 70,
        baseX: 0,
        baseY: 0
      };
    });
  }

  buildRelayOrb() {
    const container = this.add.container(0, 0).setDepth(14);
    const halo = this.add.circle(0, 0, 15, 0xffe37e, 0.28);
    const core = this.add.circle(0, 0, 7.5, 0xfff6cf, 1);
    container.add([halo, core]);
    this.relayOrb = container;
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

  drawBlockVisuals(blk, size) {
    const half = size / 2;
    const radius = Math.max(9, Math.round(size * 0.15));
    const { fill, stroke, text } = blk.activePalette;

    blk.glowGfx.clear();
    blk.glowGfx.lineStyle(Math.max(6, size * 0.12), stroke, 0.18);
    blk.glowGfx.strokeRoundedRect(-half, -half, size, size, radius);

    blk.bodyGfx.clear();
    blk.bodyGfx.fillStyle(fill, 0.96);
    blk.bodyGfx.fillRoundedRect(-half, -half, size, size, radius);
    blk.bodyGfx.lineStyle(3, stroke, 1);
    blk.bodyGfx.strokeRoundedRect(-half, -half, size, size, radius);

    blk.flashGfx.clear();
    blk.flashGfx.fillStyle(0xffe37e, 0.42);
    blk.flashGfx.fillRoundedRect(-half, -half, size, size, radius);
    blk.flashGfx.lineStyle(4, 0xfff6cf, 1);
    blk.flashGfx.strokeRoundedRect(-half, -half, size, size, radius);
    blk.flashGfx.setAlpha(0);

    blk.emblemGfx.clear();
    if (blk.motif === 'ring') {
      blk.emblemGfx.lineStyle(3, stroke, 0.9);
      blk.emblemGfx.strokeCircle(0, 0, size * 0.22);
    } else {
      const arm = size * 0.28;
      const diag = arm * 0.68;
      blk.emblemGfx.lineStyle(2.5, 0xe8fbff, 0.86);
      blk.emblemGfx.beginPath();
      blk.emblemGfx.moveTo(0, -arm);
      blk.emblemGfx.lineTo(0, arm);
      blk.emblemGfx.moveTo(-arm, 0);
      blk.emblemGfx.lineTo(arm, 0);
      blk.emblemGfx.moveTo(-diag * 0.72, -diag);
      blk.emblemGfx.lineTo(diag * 0.72, diag);
      blk.emblemGfx.moveTo(diag * 0.72, -diag);
      blk.emblemGfx.lineTo(-diag * 0.72, diag);
      blk.emblemGfx.strokePath();
    }

    blk.label.setText(`${blk.id}\n${blk.labelText}`).setColor(text);
    blk.label.setPosition(0, half + 7);
    blk.nextBadge.setPosition(0, -half - 11);
    blk.echoTag.setPosition(0, -half - 12);
    blk.targetMarker.setPosition(0, -half - 14);
  }

  drawRelayPaths() {
    this.pathGfx.clear();
    RELAY_CHAINS.forEach((chain, cIdx) => {
      const isCurrent = cIdx === this.chainIndex && this.mode !== 'complete' && this.mode !== 'eliminated';
      for (let i = 0; i < chain.steps.length - 1; i++) {
        const fromBlk = this.blocks[chain.steps[i].blockId];
        const toBlk = this.blocks[chain.steps[i + 1].blockId];
        if (!fromBlk || !toBlk) continue;

        const isNextSegment = isCurrent && i === this.chainStepIndex;
        const color = isNextSegment ? 0xffe37e : isCurrent ? 0x7cf0ce : 0x52608c;
        const alpha = isNextSegment ? 0.92 : isCurrent ? 0.58 : 0.25;
        this.pathGfx.lineStyle(isNextSegment ? 3.2 : 1.8, color, alpha);
        this.pathGfx.beginPath();
        this.pathGfx.moveTo(fromBlk.baseX, fromBlk.baseY);
        this.pathGfx.lineTo(toBlk.baseX, toBlk.baseY);
        this.pathGfx.strokePath();
      }
    });
  }

  drawLaneBox(laneKey, isActive) {
    const lane = this.lanes[laneKey];
    const { x, y, w, h } = lane.rect;
    const { bg, stroke } = lane.palette;

    lane.boxGfx.clear();
    lane.boxGfx.fillStyle(bg, isActive ? 0.86 : 0.45);
    lane.boxGfx.fillRoundedRect(x, y, w, h, 18);
    lane.boxGfx.lineStyle(isActive ? 2.8 : 1.3, stroke, isActive ? 0.95 : 0.35);
    lane.boxGfx.strokeRoundedRect(x, y, w, h, 18);

    lane.titleText.setAlpha(isActive ? 1 : 0.55);
    lane.statusBadge.setVisible(isActive);
  }

  enterStep(chainIdx, stepIdx) {
    this.chainIndex = chainIdx;
    this.chainStepIndex = stepIdx;
    const chain = RELAY_CHAINS[chainIdx];
    const step = chain ? chain.steps[stepIdx] : null;
    if (!step) return;

    if (step.watchBeats > 0 && step.shiftTo) {
      this.mode = 'watch_old';
      this.beatsRemaining = step.watchBeats;
    } else {
      this.mode = 'preview';
      this.beatsRemaining = step.previewBeats;
    }
  }

  triggerPatternShift(step) {
    const blk = this.blocks[step.blockId];
    if (!blk || !step.shiftTo) return;

    blk.pattern = [...step.shiftTo.pattern];
    blk.labelText = step.shiftTo.label;
    blk.activePalette = { ...step.shiftTo.palette };
    this.drawBlockVisuals(blk, blk.size);

    rhythmAudio.playPatternShift();
    this.showTimingFeedback('PATTERN CHANGED', step.shiftTo.palette.text, blk.id);
  }

  moveRelayOrbToBlock(blk, duration = 260) {
    if (!this.relayOrb || !blk) return;
    if (this.reducedMotion) {
      this.relayOrb.setPosition(blk.baseX, blk.baseY);
      return;
    }
    this.tweens.killTweensOf(this.relayOrb);
    this.tweens.add({
      targets: this.relayOrb,
      x: blk.baseX,
      y: blk.baseY,
      duration,
      ease: 'Cubic.Out'
    });
  }

  layoutScene() {
    const { width, height } = this.scale;
    const compact = width < 720;

    this.bgAura.setPosition(width * 0.5, height * 0.5);
    this.bgAura.setDisplaySize(Math.max(width * 0.8, 520), Math.max(height * 0.75, 440));

    const floorY = Math.round(height * 0.86);
    this.floorGfx.clear();
    this.floorGfx.fillStyle(0x141833, 0.9);
    this.floorGfx.fillRect(0, floorY, width, height - floorY);
    this.floorGfx.lineStyle(2, 0x59658e, 0.8);
    this.floorGfx.beginPath();
    this.floorGfx.moveTo(0, floorY);
    this.floorGfx.lineTo(width, floorY);
    this.floorGfx.strokePath();

    this.hud.titleText.setPosition(width / 2, compact ? 22 : 30).setFontSize(compact ? '19px' : '24px');
    this.hud.levelText.setPosition(width / 2, compact ? 44 : 56).setFontSize(compact ? '11.5px' : '13.5px');
    this.hud.backBtn.container.setPosition(Math.max(60, width * 0.065), compact ? 26 : 34);
    this.hud.muteBtn.container.setPosition(Math.min(width - 60, width * 0.935), compact ? 26 : 34);

    const hudY = compact ? 66 : 78;
    const hudH = compact ? 64 : 72;
    const marginX = Math.max(12, width * 0.035);
    const sideW = compact ? Math.min(112, width * 0.24) : Math.min(182, width * 0.175);
    const centerW = Math.min(500, width - marginX * 2 - sideW * 2 - 20);
    const centerX = width / 2 - centerW / 2;

    this.hud.leftCard.clear();
    this.hud.leftCard.fillStyle(0x171d38, 0.9);
    this.hud.leftCard.fillRoundedRect(marginX, hudY, sideW, hudH, 14);
    this.hud.leftCard.lineStyle(1.2, 0x46547c, 0.9);
    this.hud.leftCard.strokeRoundedRect(marginX, hudY, sideW, hudH, 14);

    this.hud.timeLabel.setPosition(marginX + 12, hudY + 19);
    this.hud.timeValue.setPosition(marginX + sideW - 12, hudY + 19).setFontSize(compact ? '16px' : '20px');
    this.hud.livesLabel.setPosition(marginX + 12, hudY + hudH - 20);
    this.lifeIcons.forEach((icon, i) => {
      icon.setPosition(marginX + sideW - 15 - (2 - i) * 17, hudY + hudH - 20);
    });

    this.hud.centerCard.clear();
    this.hud.centerCard.fillStyle(0x171d38, 0.92);
    this.hud.centerCard.fillRoundedRect(centerX, hudY, centerW, hudH, 14);
    this.hud.centerCard.lineStyle(1.4, 0x6876a8, 0.9);
    this.hud.centerCard.strokeRoundedRect(centerX, hudY, centerW, hudH, 14);

    this.hud.relayStatusText
      .setPosition(width / 2, hudY + 20)
      .setFontSize(compact ? '9.5px' : '11.5px');
    this.hud.promptText
      .setPosition(width / 2, hudY + 46)
      .setFontSize(compact ? '10px' : '12.5px')
      .setWordWrapWidth(Math.max(150, centerW - 18));

    const rightX = width - marginX - sideW;
    this.hud.rightCard.clear();
    this.hud.rightCard.fillStyle(0x171d38, 0.9);
    this.hud.rightCard.fillRoundedRect(rightX, hudY, sideW, hudH, 14);
    this.hud.rightCard.lineStyle(1.2, 0x46547c, 0.9);
    this.hud.rightCard.strokeRoundedRect(rightX, hudY, sideW, hudH, 14);
    this.hud.timingLabel.setPosition(rightX + 12, hudY + 20);
    this.hud.timingValue.setPosition(rightX + 12, hudY + hudH - 20).setFontSize(compact ? '12px' : '15.5px');

    const lanesTop = hudY + hudH + (compact ? 18 : 24);
    const lanesBottom = floorY - (compact ? 14 : 22);
    const lanesAvailH = Math.max(220, lanesBottom - lanesTop);
    const laneGap = compact ? 14 : 20;
    const laneH = Math.min(165, (lanesAvailH - laneGap) / 2);

    const playerX = compact ? width * 0.11 : width * 0.15;
    const laneX = playerX + (compact ? 52 : 108);
    const laneW = Math.max(220, width - laneX - (compact ? 12 : 44));

    const laneBlockIds = {
      A: ['A1', 'A2', 'A3', 'A4'],
      B: ['B1', 'B2', 'B3']
    };

    ['A', 'B'].forEach((key, idx) => {
      const ly = lanesTop + idx * (laneH + laneGap);
      const lane = this.lanes[key];
      lane.rect = { x: laneX, y: ly, w: laneW, h: laneH };

      lane.titleText.setPosition(laneX + 16, ly + 22);
      lane.statusBadge.setPosition(laneX + 82, ly + 22);

      const dotGap = compact ? 18 : 26;
      const dotsStartX = laneX + laneW - 20 - dotGap * 3;
      lane.beatDots.forEach((dot, dIdx) => {
        dot.setPosition(dotsStartX + dIdx * dotGap, ly + 22);
      });

      const laneBlocks = laneBlockIds[key].map((id) => this.blocks[id]);
      const count = laneBlocks.length;
      const blockSize = Phaser.Math.Clamp(Math.min((laneW - 56) / 5.2, laneH * 0.45), 38, 76);
      const blockGap = Math.max(12, blockSize * 0.36);
      const totalW = blockSize * count + blockGap * (count - 1);
      const startX = laneX + (laneW - totalW) / 2 + blockSize / 2;
      const blockY = ly + laneH * 0.56;

      laneBlocks.forEach((blk, bIdx) => {
        blk.size = blockSize;
        blk.baseX = startX + bIdx * (blockSize + blockGap);
        blk.baseY = blockY;
        blk.container.setPosition(blk.baseX, blk.baseY);
        this.drawBlockVisuals(blk, blockSize);
      });
    });

    this.drawRelayPaths();

    const step = this.getCurrentStep();
    const activeBlock = step ? this.blocks[step.blockId] : null;
    if (this.relayOrb && activeBlock) {
      this.relayOrb.setPosition(activeBlock.baseX, activeBlock.baseY);
    }

    const playerScale = compact ? 0.62 : Phaser.Math.Clamp(width / 1280, 0.74, 0.94);
    this.player.baseX = playerX;
    this.player.scale = playerScale;
    const activeLane = this.lanes[activeBlock ? activeBlock.lane : 'A'];
    this.player.baseY = activeLane.rect.y + activeLane.rect.h * 0.55;
    this.player.container.setPosition(this.player.baseX, this.player.baseY).setScale(playerScale);

    this.hud.controlsHint
      .setPosition(width / 2, height - Math.max(20, (height - floorY) * 0.48))
      .setFontSize(compact ? '10px' : '12.5px')
      .setWordWrapWidth(width * 0.92);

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

    this.refreshStageState();
  }

  getCurrentChain() {
    return RELAY_CHAINS[this.chainIndex] || null;
  }

  getCurrentStep() {
    const chain = this.getCurrentChain();
    return chain ? chain.steps[this.chainStepIndex] || null : null;
  }

  refreshStageState() {
    this.lifeIcons.forEach((icon, i) => {
      icon.setColor(i < this.lives ? '#ff9ab7' : '#3d385c');
    });

    const chain = this.getCurrentChain();
    const step = this.getCurrentStep();
    const activeBlock = step ? this.blocks[step.blockId] : null;
    const nextStep = chain ? chain.steps[this.chainStepIndex + 1] : null;
    const nextBlock = nextStep ? this.blocks[nextStep.blockId] : null;
    const activeLaneKey = activeBlock ? activeBlock.lane : null;

    ['A', 'B'].forEach((key) => {
      this.drawLaneBox(key, key === activeLaneKey && this.mode !== 'complete' && this.mode !== 'eliminated');
    });

    if (chain && step && activeBlock && this.mode !== 'complete' && this.mode !== 'eliminated') {
      const nextText = nextBlock ? `NEXT: ${nextBlock.id}` : 'END';
      this.hud.relayStatusText
        .setText(`LANE ${activeLaneKey} · NOW: ${activeBlock.id} · ${nextText} · RELAY ${chain.id} (${this.chainStepIndex}/${chain.steps.length})`)
        .setColor(activeBlock.activePalette.text);

      let prompt = step.playPrompt;
      let promptColor = activeBlock.activePalette.text;
      if (this.mode === 'watch_old') {
        prompt = step.watchPrompt;
        promptColor = '#ffe37e';
      } else if (this.mode === 'preview') {
        prompt = step.previewPrompt;
        promptColor = '#ffe37e';
      }
      this.hud.promptText.setText(prompt).setColor(promptColor);

      const targetLane = this.lanes[activeLaneKey];
      const nextY = targetLane.rect.y + targetLane.rect.h * 0.55;
      if (this.reducedMotion) {
        this.player.baseY = nextY;
        this.player.container.y = nextY;
      } else {
        this.tweens.add({
          targets: this.player,
          baseY: nextY,
          duration: 240,
          ease: 'Cubic.Out'
        });
      }
    }

    Object.values(this.blocks).forEach((blk) => {
      if (blk.passed) {
        blk.container.setAlpha(0.18);
        blk.targetMarker.setAlpha(0);
        blk.nextBadge.setAlpha(0);
        blk.echoTag.setAlpha(0);
        return;
      }

      const isTarget = activeBlock && blk.id === activeBlock.id && this.mode !== 'complete' && this.mode !== 'eliminated';
      const isNext = nextBlock && blk.id === nextBlock.id && this.mode !== 'complete' && this.mode !== 'eliminated';

      if (isTarget) {
        blk.container.setAlpha(1);
        blk.targetMarker.setAlpha(this.mode === 'play' ? 1 : 0);
        blk.nextBadge.setAlpha(0);
      } else if (isNext) {
        blk.container.setAlpha(0.76);
        blk.targetMarker.setAlpha(0);
        blk.nextBadge.setAlpha(1);
      } else {
        blk.container.setAlpha(0.35);
        blk.targetMarker.setAlpha(0);
        blk.nextBadge.setAlpha(0);
      }
    });

    if (this.relayOrb) {
      this.relayOrb.setVisible(this.mode !== 'complete' && this.mode !== 'eliminated');
    }

    this.drawRelayPaths();
  }

  handleKeyboardStrike() {
    this.processStrike(null);
  }

  handlePointerDown(pointer) {
    if (pointer.button !== 0 && pointer.pointerType === 'mouse') return;
    this.processStrike(pointer);
  }

  getNearestDelta(pattern, elapsed) {
    const currentBar = Math.floor(elapsed / BAR_MS);
    let bestDelta = Infinity;
    for (let bar = Math.max(0, currentBar - 1); bar <= currentBar + 1; bar++) {
      for (const offset of pattern) {
        const hitTime = (bar * BAR_BEATS + offset) * BEAT_MS;
        const delta = elapsed - hitTime;
        if (Math.abs(delta) < Math.abs(bestDelta)) {
          bestDelta = delta;
        }
      }
    }
    return bestDelta;
  }

  getEchoPattern(blk) {
    if (blk.echoDelay == null) return [];
    return blk.pattern.map((p) => (p + blk.echoDelay) % BAR_BEATS);
  }

  processStrike(pointer) {
    if (this.mode === 'complete' || this.mode === 'eliminated') return;
    if (this.time.now < this.strikeCooldownUntil) return;
    this.strikeCooldownUntil = this.time.now + 140;

    rhythmAudio.unlock();

    const step = this.getCurrentStep();
    if (!step) return;
    const target = this.blocks[step.blockId];

    if (this.mode === 'watch_old' || this.mode === 'preview') {
      this.showTimingFeedback('WATCH PREVIEW', '#ffe37e', target.id);
      return;
    }

    if (pointer) {
      const inactiveKey = target.lane === 'A' ? 'B' : 'A';
      const r = this.lanes[inactiveKey].rect;
      if (pointer.x >= r.x && pointer.x <= r.x + r.w && pointer.y >= r.y && pointer.y <= r.y + r.h) {
        this.animatePlayerStrike();
        this.applyMistake('WRONG LANE', target.id);
        return;
      }
    }

    this.animatePlayerStrike();
    const elapsed = this.time.now - this.startTime;
    const realDelta = this.getNearestDelta(target.pattern, elapsed);
    const echoPattern = this.getEchoPattern(target);
    const echoDelta = echoPattern.length ? this.getNearestDelta(echoPattern, elapsed) : Infinity;

    if (Math.abs(realDelta) <= ON_BEAT_WINDOW_MS) {
      target.passed = true;
      target.echoGfx.clear();
      target.echoTag.setAlpha(0);
      this.spawnShatterParticles(target);
      rhythmAudio.playBreak(this.chainStepIndex);
      this.showTimingFeedback('ON BEAT', '#7cf0ce', target.id);
      this.advanceRelay();
    } else if (Math.abs(echoDelta) <= ON_BEAT_WINDOW_MS) {
      this.applyMistake('ECHO! RELAY RESET', target.id);
    } else if (realDelta < -ON_BEAT_WINDOW_MS && realDelta >= -NEAR_WINDOW_MS) {
      this.applyMistake('EARLY', target.id);
    } else if (realDelta > ON_BEAT_WINDOW_MS && realDelta <= NEAR_WINDOW_MS) {
      this.applyMistake('LATE', target.id);
    } else {
      this.applyMistake('RELAY RESET', target.id);
    }
  }

  applyMistake(label, blockId) {
    this.lives = Math.max(0, this.lives - 1);
    rhythmAudio.playMiss();

    // Send the relay pulse back to the start of the current relay chain
    const chain = this.getCurrentChain();
    if (chain) {
      chain.steps.forEach((s) => {
        const b = this.blocks[s.blockId];
        if (!b) return;
        b.passed = false;
        b.pattern = [...b.initialPattern];
        b.labelText = b.label;
        b.activePalette = { ...b.basePalette };
        this.drawBlockVisuals(b, b.size);
      });
      this.enterStep(this.chainIndex, 0);
      const startBlk = this.blocks[chain.steps[0].blockId];
      this.moveRelayOrbToBlock(startBlk, 320);
    }

    this.showTimingFeedback(label, '#ff9ab7', blockId);
    this.refreshStageState();

    if (this.lives <= 0) {
      this.finishLevel(false, 'OUT OF LIVES');
    }
  }

  advanceRelay() {
    const chain = this.getCurrentChain();
    if (!chain) return;

    const nextStepIdx = this.chainStepIndex + 1;
    if (nextStepIdx < chain.steps.length) {
      rhythmAudio.playSwitch();
      this.enterStep(this.chainIndex, nextStepIdx);
      const nextBlk = this.blocks[chain.steps[nextStepIdx].blockId];
      this.moveRelayOrbToBlock(nextBlk, 280);
      this.refreshStageState();
      return;
    }

    const nextChainIdx = this.chainIndex + 1;
    if (nextChainIdx >= RELAY_CHAINS.length) {
      this.chainIndex = nextChainIdx;
      this.refreshStageState();
      this.finishLevel(true, 'PULSE MATCHED!');
      return;
    }

    this.enterStep(nextChainIdx, 0);
    const startBlk = this.blocks[RELAY_CHAINS[nextChainIdx].steps[0].blockId];
    this.moveRelayOrbToBlock(startBlk, 280);
    this.refreshStageState();
  }

  spawnShatterParticles(target) {
    if (this.reducedMotion) return;
    const shardCount = 10;
    for (let i = 0; i < shardCount; i++) {
      const angle = (Math.PI * 2 * i) / shardCount + Phaser.Math.FloatBetween(-0.2, 0.2);
      const dist = Phaser.Math.FloatBetween(26, 68);
      const shard = this.add.rectangle(
        target.baseX,
        target.baseY,
        Phaser.Math.Between(6, 10),
        Phaser.Math.Between(6, 10),
        target.activePalette.stroke
      ).setDepth(8);

      this.tweens.add({
        targets: shard,
        x: target.baseX + Math.cos(angle) * dist,
        y: target.baseY + Math.sin(angle) * dist,
        angle: Phaser.Math.Between(-180, 180),
        alpha: 0,
        scale: 0.2,
        duration: 350,
        ease: 'Cubic.Out',
        onComplete: () => shard.destroy()
      });
    }
  }

  animatePlayerStrike() {
    if (this.reducedMotion) return;
    this.tweens.killTweensOf(this.player.batonGfx);
    this.tweens.add({
      targets: this.player.container,
      x: this.player.baseX + 18 * this.player.scale,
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

  showTimingFeedback(label, color, blockId) {
    this.hud.timingValue.setText(label).setColor(color);
    const blk = blockId ? this.blocks[blockId] : null;
    const fxX = blk ? blk.baseX : this.scale.width / 2;
    const fxY = blk ? blk.baseY - blk.size * 0.85 : this.scale.height * 0.45;

    if (this.feedbackTween) this.feedbackTween.stop();
    this.hud.floatingFeedback.setText(label).setColor(color).setPosition(fxX, fxY).setAlpha(1);

    if (this.reducedMotion) {
      this.time.delayedCall(600, () => {
        if (this.hud.floatingFeedback) this.hud.floatingFeedback.setAlpha(0);
      });
      return;
    }

    this.feedbackTween = this.tweens.add({
      targets: this.hud.floatingFeedback,
      y: fxY - 22,
      alpha: 0,
      duration: 600,
      ease: 'Cubic.Out'
    });
  }

  finishLevel(won, heading) {
    this.mode = won ? 'complete' : 'eliminated';
    this.refreshStageState();

    if (won) {
      rhythmAudio.playVictory();
      const secsLeft = Math.max(0, Math.ceil((this.timerDeadline - this.time.now) / 1000));
      this.hud.promptText.setText('ALL RELAY CHAINS COMPLETED!').setColor('#7cf0ce');
      this.endOverlay.title.setText('PULSE MATCHED!').setColor('#ffe37e');
      this.endOverlay.subtitle.setText(`Level 9 Complete · ${secsLeft}s remaining · ${this.lives} lives left`);
    } else {
      this.hud.promptText.setText('LEVEL ENDED — TRY AGAIN').setColor('#ff9ab7');
      this.endOverlay.title.setText(heading).setColor('#ff9ab7');
      this.endOverlay.subtitle.setText('Pass the pulse cleanly along each relay chain.');
    }

    this.endOverlay.group.setVisible(true);
  }

  getActivePatternPulse(pattern, beatInBarFloat) {
    let bestPulse = 0;
    for (const offset of pattern) {
      let dist = beatInBarFloat - offset;
      if (dist < 0) dist += BAR_BEATS;
      if (dist >= 0 && dist <= 0.45) {
        const pulse = Math.pow(1 - dist / 0.45, 2.2);
        if (pulse > bestPulse) bestPulse = pulse;
      }
    }
    return bestPulse;
  }

  drawEchoVisual(blk, echoPulse) {
    blk.echoGfx.clear();
    if (echoPulse <= 0) {
      blk.echoTag.setAlpha(0);
      return;
    }

    const expand = this.reducedMotion ? 0 : (1 - echoPulse) * blk.size * 0.24;
    const size = blk.size + expand;
    const half = size / 2;
    const rad = Math.max(9, Math.round(size * 0.15));

    blk.echoGfx.lineStyle(3, ECHO_COLOR, echoPulse * 0.9);
    blk.echoGfx.strokeRoundedRect(-half, -half, size, size, rad);
    blk.echoTag.setAlpha(Math.min(1, echoPulse * 1.4));
  }

  update(time) {
    if (time < this.startTime) return;
    if (this.mode === 'complete' || this.mode === 'eliminated') return;

    const remainingMs = Math.max(0, this.timerDeadline - time);
    const secs = Math.ceil(remainingMs / 1000);
    this.hud.timeValue.setText(`${secs}s`);
    this.hud.timeValue.setColor(secs <= 10 ? '#ff9ab7' : '#ffffff');

    if (remainingMs <= 0) {
      this.finishLevel(false, "TIME'S UP");
      return;
    }

    const elapsed = time - this.startTime;
    const eighthIndex = Math.floor(elapsed / EIGHTH_MS);
    const beatInBarFloat = (elapsed % BAR_MS) / BEAT_MS;
    const beatInBar = Math.floor(beatInBarFloat);

    const step = this.getCurrentStep();
    const activeTarget = step ? this.blocks[step.blockId] : null;
    const echoPattern = activeTarget ? this.getEchoPattern(activeTarget) : [];

    if (eighthIndex !== this.lastEighthIndex) {
      this.lastEighthIndex = eighthIndex;
      const posInBar = (eighthIndex % 8) * 0.5;
      const isQuarter = Number.isInteger(posInBar);
      const isRealHit = activeTarget ? activeTarget.pattern.includes(posInBar) : false;
      const isEchoHit = echoPattern.includes(posInBar);

      if (isQuarter) {
        rhythmAudio.playBeat(isRealHit, posInBar === 0);

        if (this.mode === 'watch_old') {
          this.beatsRemaining -= 1;
          if (this.beatsRemaining <= 0) {
            this.triggerPatternShift(step);
            this.mode = 'preview';
            this.beatsRemaining = step.previewBeats;
            this.refreshStageState();
          }
        } else if (this.mode === 'preview') {
          this.beatsRemaining -= 1;
          if (this.beatsRemaining <= 0) {
            this.mode = 'play';
            this.refreshStageState();
          }
        }
      } else if (isRealHit) {
        rhythmAudio.playBeat(true, false);
      }

      if (isEchoHit && !isRealHit) {
        rhythmAudio.playEcho();
      }
    }

    ['A', 'B'].forEach((laneKey) => {
      const lane = this.lanes[laneKey];
      const isLaneActive = activeTarget && activeTarget.lane === laneKey;
      lane.beatDots.forEach((dot, dIdx) => {
        if (dIdx === beatInBar) {
          dot.setFillStyle(isLaneActive ? 0xf7d66b : 0x8998c9);
          dot.setRadius(this.reducedMotion ? 8.5 : 9.5);
        } else {
          dot.setFillStyle(0x4b5578);
          dot.setRadius(6.5);
        }
      });
    });

    if (this.player && !this.reducedMotion) {
      const beatFrac = beatInBarFloat - beatInBar;
      const bob = Math.sin(beatFrac * Math.PI) * -3.5;
      this.player.container.y = this.player.baseY + bob;
    }

    Object.values(this.blocks).forEach((blk) => {
      blk.ringGfx.clear();
      if (blk.passed) return;

      const isCurrent = activeTarget && blk.id === activeTarget.id;
      const realPulse = isCurrent ? this.getActivePatternPulse(blk.pattern, beatInBarFloat) : 0;
      const echoPulse = isCurrent ? this.getActivePatternPulse(this.getEchoPattern(blk), beatInBarFloat) : 0;

      this.drawEchoVisual(blk, echoPulse);

      if (realPulse > 0) {
        blk.flashGfx.setAlpha(realPulse * 0.95);
        blk.container.setScale(this.reducedMotion ? 1 : 1 + realPulse * 0.11);

        if (!this.reducedMotion) {
          const expand = (1 - realPulse) * blk.size * 0.28;
          const ringSize = blk.size + expand;
          const half = ringSize / 2;
          const rad = Math.max(9, Math.round(ringSize * 0.15));
          blk.ringGfx.lineStyle(3, 0xffe37e, realPulse * 0.9);
          blk.ringGfx.strokeRoundedRect(-half, -half, ringSize, ringSize, rad);
        }
      } else {
        blk.flashGfx.setAlpha(0);
        blk.container.setScale(1);
      }
    });
  }
}
