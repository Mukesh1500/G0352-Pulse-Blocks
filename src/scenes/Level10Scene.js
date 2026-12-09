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

const SHIFTED_PALETTE = { fill: 0x532b47, stroke: 0xff9ab7, text: '#ff9ab7' };

const NODE_CONFIGS = [
  // Phase 1: Pattern Reading
  { id: 'A1', type: 'block', lane: 'A', phase: 0, label: 'STEADY', pattern: [0, 1, 2, 3], echoDelay: null, motif: 'star' },
  { id: 'B1', type: 'block', lane: 'B', phase: 0, label: 'SYNCOPATED', pattern: [0.5, 2, 3.5], echoDelay: null, motif: 'ring' },
  // Phase 2: Cross-Lane Pulse-Lock Cascade
  { id: 'LOCK_A', type: 'lock', lane: 'A', phase: 1, label: 'OFFBEAT + ECHO', pattern: [0.5, 2.5], echoDelay: 1, unlocks: 'B2' },
  { id: 'B2', type: 'block', lane: 'B', phase: 1, label: 'HALF-TIME', pattern: [0, 2], echoDelay: null, motif: 'ring', locked: true },
  { id: 'A2', type: 'block', lane: 'A', phase: 1, label: 'OFFBEAT', pattern: [0.5, 2.5], echoDelay: null, motif: 'star' },
  // Phase 3: Final Relay Chain with Pattern Shift + Echo
  { id: 'B3', type: 'block', lane: 'B', phase: 2, label: 'RELAY START', pattern: [0, 2], echoDelay: null, motif: 'ring' },
  { id: 'A3', type: 'block', lane: 'A', phase: 2, label: 'STEADY', pattern: [0, 1, 2, 3], echoDelay: 0.5, motif: 'star' }
];

const PHASES = [
  {
    id: 1,
    name: 'PHASE 1 · PATTERN READ',
    steps: [
      {
        nodeId: 'A1',
        watchBeats: 0,
        previewBeats: 3,
        shiftTo: null,
        previewPrompt: 'PHASE 1 · PREVIEW A1 STEADY BEAT',
        playPrompt: 'STRIKE A1 ON EVERY BEAT'
      },
      {
        nodeId: 'B1',
        watchBeats: 0,
        previewBeats: 4,
        shiftTo: null,
        previewPrompt: 'SWITCH TO LANE B · PREVIEW SYNCOPATED',
        playPrompt: 'STRIKE B1 ON THE SYNCOPATED PULSE'
      }
    ]
  },
  {
    id: 2,
    name: 'PHASE 2 · LOCK CASCADE',
    steps: [
      {
        nodeId: 'LOCK_A',
        watchBeats: 0,
        previewBeats: 4,
        shiftTo: null,
        previewPrompt: 'LOCK A · GOLD = REAL OFFBEAT · PURPLE = ECHO',
        playPrompt: 'HIT LOCK A REAL OFFBEATS (2 HITS) TO UNLOCK B2'
      },
      {
        nodeId: 'B2',
        watchBeats: 0,
        previewBeats: 3,
        shiftTo: null,
        previewPrompt: 'B2 UNLOCKED! PREVIEW CASCADE START',
        playPrompt: 'STRIKE B2 TO CASCADE INTO A2'
      },
      {
        nodeId: 'A2',
        watchBeats: 0,
        previewBeats: 3,
        shiftTo: null,
        previewPrompt: 'CASCADE -> A2! PREVIEW OFFBEAT',
        playPrompt: 'STRIKE A2 ON THE OFFBEATS'
      }
    ]
  },
  {
    id: 3,
    name: 'PHASE 3 · FINAL RELAY',
    steps: [
      {
        nodeId: 'B3',
        watchBeats: 0,
        previewBeats: 3,
        shiftTo: null,
        previewPrompt: 'FINAL RELAY · PREVIEW B3 IN LANE B',
        playPrompt: 'STRIKE B3 TO PASS RELAY ORB TO A3'
      },
      {
        nodeId: 'A3',
        watchBeats: 2,
        previewBeats: 4,
        shiftTo: { label: 'SHIFTED + ECHO', pattern: [0.5, 2.5], echoDelay: 0.5, palette: SHIFTED_PALETTE },
        watchPrompt: 'ORB AT A3 · PATTERN SHIFT INCOMING',
        previewPrompt: 'PATTERN CHANGED! GOLD = REAL · PURPLE = ECHO',
        playPrompt: 'FINAL STRIKE · HIT A3 GOLD PULSE ONLY'
      }
    ]
  }
];

/**
 * Level 10: Pulse Master
 * Final exam combining steady/syncopated rhythms, offbeats, two-lane switching,
 * pattern shifts, echoes, pulse locks, cascades, and relays at 80 BPM / 60s / 3 lives.
 */
export class Level10Scene extends Phaser.Scene {
  constructor() {
    super({ key: 'Level10Scene' });
    this.reducedMotion = false;
    this.startTime = 0;
    this.timerDeadline = 0;
    this.lastEighthIndex = -1;
    this.phaseIndex = 0;
    this.stepIndex = 0;
    this.mode = 'preview'; // 'watch_old' | 'preview' | 'play' | 'complete' | 'gameover'
    this.beatsRemaining = 0;
    this.lockProgress = 0;
    this.lives = MAX_LIVES;
    this.strikeCooldownUntil = 0;

    this.nodes = {};
    this.lanes = {};
    this.linksGfx = null;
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
    this.phaseIndex = 0;
    this.stepIndex = 0;
    this.lockProgress = 0;
    this.lastEighthIndex = -1;
    this.strikeCooldownUntil = 0;
    this.startTime = this.time.now + 120;
    this.timerDeadline = this.startTime + LEVEL_TIME_MS;

    this.createAuraTexture();
    this.buildBackground();
    this.buildHud();
    this.buildLanes();
    this.buildPlayer();
    this.buildNodes();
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
    if (this.textures.exists('l10-aura')) return;
    const size = 512;
    const tex = this.textures.createCanvas('l10-aura', size, size);
    const ctx = tex.getContext();
    const c = size / 2;
    const grad = ctx.createRadialGradient(c, c, 0, c, c, c);
    grad.addColorStop(0, 'rgba(102, 58, 213, 0.38)');
    grad.addColorStop(0.55, 'rgba(72, 45, 145, 0.16)');
    grad.addColorStop(1, 'rgba(72, 45, 145, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    tex.refresh();
  }

  buildBackground() {
    this.bgAura = this.add.image(0, 0, 'l10-aura').setBlendMode(Phaser.BlendModes.SCREEN).setDepth(0);
    this.floorGfx = this.add.graphics().setDepth(1);
    this.linksGfx = this.add.graphics().setDepth(3);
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

    this.hud.levelText = this.add.text(0, 0, 'LEVEL 10 · PULSE MASTER', {
      fontFamily: fontDisplay,
      fontSize: '13px',
      fontStyle: '700',
      color: '#ffe37e'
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

    // Center Card: Phase, Active Lane, Target, Rhythm, Lock/Cascade/Relay Progress, & Prompt
    this.hud.centerCard = this.add.graphics().setDepth(9);
    this.hud.statusLineText = this.add.text(0, 0, 'PHASE 1 · LANE A · A1 (STEADY)', {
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
      fontSize: '16.5px',
      fontStyle: '800',
      color: '#7cf0ce'
    }).setOrigin(0, 0.5).setDepth(10);

    this.hud.controlsHint = this.add.text(
      0,
      0,
      'Space / Click / Tap  ·  Gold = Real Pulse  ·  Purple = Echo (Ignore)  ·  80 BPM · 60s',
      {
        fontFamily: fontBody,
        fontSize: '12px',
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

  buildNodes() {
    this.nodes = {};
    NODE_CONFIGS.forEach((cfg) => {
      const palette = LANE_COLORS[cfg.lane];
      const container = this.add.container(0, 0).setDepth(6);
      const ringGfx = this.add.graphics();
      const echoGfx = this.add.graphics();
      const glowGfx = this.add.graphics();
      const bodyGfx = this.add.graphics();
      const flashGfx = this.add.graphics();
      const emblemGfx = this.add.graphics();
      const shieldGfx = this.add.graphics();
      const progressGfx = this.add.graphics();

      const label = this.add.text(0, 0, `${cfg.id}\n${cfg.label}`, {
        fontFamily: 'Outfit, system-ui, sans-serif',
        fontSize: '9.5px',
        fontStyle: '700',
        color: cfg.type === 'lock' ? '#ffe37e' : palette.text,
        align: 'center'
      }).setOrigin(0.5, 0);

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
        shieldGfx,
        progressGfx,
        label,
        echoTag,
        targetMarker
      ]);

      this.nodes[cfg.id] = {
        ...cfg,
        basePalette: { fill: palette.fill, stroke: palette.stroke, text: cfg.type === 'lock' ? '#ffe37e' : palette.text },
        activePalette: { fill: palette.fill, stroke: palette.stroke, text: cfg.type === 'lock' ? '#ffe37e' : palette.text },
        labelText: cfg.label,
        initialPattern: [...cfg.pattern],
        initialEchoDelay: cfg.echoDelay,
        initialLocked: Boolean(cfg.locked),
        container,
        ringGfx,
        echoGfx,
        glowGfx,
        bodyGfx,
        flashGfx,
        emblemGfx,
        shieldGfx,
        progressGfx,
        label,
        echoTag,
        targetMarker,
        done: false,
        activated: false,
        locked: Boolean(cfg.locked),
        size: 70,
        baseX: 0,
        baseY: 0
      };
    });
  }

  buildRelayOrb() {
    const container = this.add.container(0, 0).setDepth(14).setVisible(false);
    const halo = this.add.circle(0, 0, 15, 0xffe37e, 0.3);
    const core = this.add.circle(0, 0, 7.5, 0xfff6cf, 1);
    container.add([halo, core]);
    this.relayOrb = container;
  }

  buildEndOverlay() {
    const group = this.add.container(0, 0).setDepth(30).setVisible(false);
    const dimmer = this.add.graphics();
    const card = this.add.graphics();

    const title = this.add.text(0, -54, '', {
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

    const actionBtn = this.createTextButton(-76, 54, 'TRY AGAIN', () => {
      this.scene.restart();
    });

    const titleBtn = this.createTextButton(76, 54, 'BACK TO TITLE', () => {
      window.dispatchEvent(new CustomEvent('pulseblocks:return-title'));
    });

    group.add([dimmer, card, title, subtitle, actionBtn.container, titleBtn.container]);
    this.endOverlay = { group, dimmer, card, title, subtitle, actionBtn, titleBtn };
  }

  drawNodeVisuals(node, size) {
    const half = size / 2;
    node.glowGfx.clear();
    node.bodyGfx.clear();
    node.flashGfx.clear();
    node.emblemGfx.clear();
    node.shieldGfx.clear();
    node.progressGfx.clear();

    if (node.type === 'lock') {
      const stroke = node.activated ? 0x7cf0ce : 0xffe37e;
      const fill = node.activated ? 0x184c47 : 0x453618;
      const r = half * 0.9;
      const pts = [
        { x: 0, y: -r },
        { x: r, y: 0 },
        { x: 0, y: r },
        { x: -r, y: 0 }
      ];

      node.glowGfx.lineStyle(Math.max(7, size * 0.12), stroke, 0.2);
      node.glowGfx.strokePoints(pts, true);

      node.bodyGfx.fillStyle(fill, 0.96);
      node.bodyGfx.fillPoints(pts, true);
      node.bodyGfx.lineStyle(3, stroke, 1);
      node.bodyGfx.strokePoints(pts, true);

      node.flashGfx.fillStyle(0xffe37e, 0.42);
      node.flashGfx.fillPoints(pts, true);
      node.flashGfx.lineStyle(4, 0xfff6cf, 1);
      node.flashGfx.strokePoints(pts, true);
      node.flashGfx.setAlpha(0);

      node.emblemGfx.lineStyle(2.5, 0xfff3c4, 0.92);
      node.emblemGfx.strokeCircle(0, -size * 0.04, size * 0.14);
      node.emblemGfx.strokeRect(-size * 0.15, size * 0.03, size * 0.3, size * 0.2);

      const step = this.getCurrentStep();
      const isActiveLock = step && step.nodeId === node.id;
      const filled = node.activated ? node.pattern.length : isActiveLock ? this.lockProgress : 0;
      const total = node.pattern.length;
      const pipGap = 11;
      const startX = -((total - 1) * pipGap) / 2;
      for (let i = 0; i < total; i++) {
        node.progressGfx.fillStyle(i < filled ? 0x7cf0ce : 0x3b4466, 1);
        node.progressGfx.fillCircle(startX + i * pipGap, -half - 6, 3.8);
      }
    } else {
      const radius = Math.max(9, Math.round(size * 0.15));
      const { fill, stroke } = node.activePalette;

      node.glowGfx.lineStyle(Math.max(6, size * 0.12), stroke, 0.18);
      node.glowGfx.strokeRoundedRect(-half, -half, size, size, radius);

      node.bodyGfx.fillStyle(fill, 0.96);
      node.bodyGfx.fillRoundedRect(-half, -half, size, size, radius);
      node.bodyGfx.lineStyle(3, stroke, 1);
      node.bodyGfx.strokeRoundedRect(-half, -half, size, size, radius);

      node.flashGfx.fillStyle(0xffe37e, 0.42);
      node.flashGfx.fillRoundedRect(-half, -half, size, size, radius);
      node.flashGfx.lineStyle(4, 0xfff6cf, 1);
      node.flashGfx.strokeRoundedRect(-half, -half, size, size, radius);
      node.flashGfx.setAlpha(0);

      if (node.motif === 'ring') {
        node.emblemGfx.lineStyle(3, stroke, 0.9);
        node.emblemGfx.strokeCircle(0, 0, size * 0.22);
      } else {
        const arm = size * 0.28;
        const diag = arm * 0.68;
        node.emblemGfx.lineStyle(2.5, 0xe8fbff, 0.85);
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

      if (node.locked && !node.done) {
        const sh = half + 6;
        node.shieldGfx.fillStyle(0xffe37e, 0.14);
        node.shieldGfx.fillRoundedRect(-sh, -sh, sh * 2, sh * 2, radius + 4);
        node.shieldGfx.lineStyle(2.5, 0xffe37e, 0.85);
        node.shieldGfx.strokeRoundedRect(-sh, -sh, sh * 2, sh * 2, radius + 4);
      }
    }

    node.label.setText(`${node.id}\n${node.labelText}`).setColor(node.activePalette.text);
    node.label.setPosition(0, half + 7);
    node.echoTag.setPosition(0, -half - 15);
    node.targetMarker.setPosition(0, -half - 16);
  }

  drawLinks() {
    this.linksGfx.clear();
    const links = [
      { from: 'LOCK_A', to: 'B2', phase: 1, step: 0 },
      { from: 'B2', to: 'A2', phase: 1, step: 1 },
      { from: 'B3', to: 'A3', phase: 2, step: 0 }
    ];

    links.forEach((link) => {
      const fromNode = this.nodes[link.from];
      const toNode = this.nodes[link.to];
      if (!fromNode || !toNode) return;

      const isActiveLink =
        this.phaseIndex === link.phase &&
        this.stepIndex === link.step &&
        this.mode !== 'complete' &&
        this.mode !== 'gameover';
      const isPhaseActive = this.phaseIndex === link.phase;
      const color = isActiveLink ? 0xffe37e : isPhaseActive ? 0x7cf0ce : 0x52608c;
      const alpha = isActiveLink ? 0.92 : isPhaseActive ? 0.55 : 0.25;

      this.linksGfx.lineStyle(isActiveLink ? 3.2 : 1.8, color, alpha);
      this.linksGfx.beginPath();
      this.linksGfx.moveTo(fromNode.baseX, fromNode.baseY);
      this.linksGfx.lineTo(toNode.baseX, toNode.baseY);
      this.linksGfx.strokePath();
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

  enterStep(phaseIdx, stepIdx) {
    this.phaseIndex = phaseIdx;
    this.stepIndex = stepIdx;
    const phase = PHASES[phaseIdx];
    const step = phase ? phase.steps[stepIdx] : null;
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
    const node = this.nodes[step.nodeId];
    if (!node || !step.shiftTo) return;

    node.pattern = [...step.shiftTo.pattern];
    node.echoDelay = step.shiftTo.echoDelay;
    node.labelText = step.shiftTo.label;
    node.activePalette = { ...step.shiftTo.palette };
    this.drawNodeVisuals(node, node.size);

    rhythmAudio.playPatternShift();
    this.showTimingFeedback('PATTERN CHANGED', step.shiftTo.palette.text, node.id);
  }

  moveRelayOrbToNode(node, duration = 260) {
    if (!this.relayOrb || !node) return;
    if (this.reducedMotion) {
      this.relayOrb.setPosition(node.baseX, node.baseY);
      return;
    }
    this.tweens.killTweensOf(this.relayOrb);
    this.tweens.add({
      targets: this.relayOrb,
      x: node.baseX,
      y: node.baseY,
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
    const centerW = Math.min(520, width - marginX * 2 - sideW * 2 - 20);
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

    this.hud.statusLineText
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

    const laneNodeIds = {
      A: ['A1', 'LOCK_A', 'A2', 'A3'],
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

      const laneNodes = laneNodeIds[key].map((id) => this.nodes[id]);
      const count = laneNodes.length;
      const blockSize = Phaser.Math.Clamp(Math.min((laneW - 56) / 5.2, laneH * 0.45), 38, 76);
      const blockGap = Math.max(12, blockSize * 0.36);
      const totalW = blockSize * count + blockGap * (count - 1);
      const startX = laneX + (laneW - totalW) / 2 + blockSize / 2;
      const blockY = ly + laneH * 0.56;

      laneNodes.forEach((node, nIdx) => {
        node.size = blockSize;
        node.baseX = startX + nIdx * (blockSize + blockGap);
        node.baseY = blockY;
        node.container.setPosition(node.baseX, node.baseY);
        this.drawNodeVisuals(node, blockSize);
      });
    });

    this.drawLinks();

    const step = this.getCurrentStep();
    const activeNode = step ? this.nodes[step.nodeId] : null;
    if (this.relayOrb && this.phaseIndex === 2 && activeNode) {
      this.relayOrb.setPosition(activeNode.baseX, activeNode.baseY);
    }

    const playerScale = compact ? 0.62 : Phaser.Math.Clamp(width / 1280, 0.74, 0.94);
    this.player.baseX = playerX;
    this.player.scale = playerScale;
    const activeLane = this.lanes[activeNode ? activeNode.lane : 'A'];
    this.player.baseY = activeLane.rect.y + activeLane.rect.h * 0.55;
    this.player.container.setPosition(this.player.baseX, this.player.baseY).setScale(playerScale);

    this.hud.controlsHint
      .setPosition(width / 2, height - Math.max(20, (height - floorY) * 0.48))
      .setFontSize(compact ? '10px' : '12px')
      .setWordWrapWidth(width * 0.92);

    if (this.endOverlay) {
      const { group, dimmer, card } = this.endOverlay;
      group.setPosition(width / 2, height / 2);
      dimmer.clear();
      dimmer.fillStyle(0x070814, 0.78);
      dimmer.fillRect(-width / 2, -height / 2, width, height);

      const cw = Math.min(width * 0.88, 440);
      const ch = 225;
      card.clear();
      card.fillStyle(0x161433, 0.97);
      card.fillRoundedRect(-cw / 2, -ch / 2, cw, ch, 22);
      card.lineStyle(2, 0xffe37e, 0.85);
      card.strokeRoundedRect(-cw / 2, -ch / 2, cw, ch, 22);
    }

    this.refreshStageState();
  }

  getCurrentPhase() {
    return PHASES[this.phaseIndex] || null;
  }

  getCurrentStep() {
    const phase = this.getCurrentPhase();
    return phase ? phase.steps[this.stepIndex] || null : null;
  }

  refreshStageState() {
    this.lifeIcons.forEach((icon, i) => {
      icon.setColor(i < this.lives ? '#ff9ab7' : '#3d385c');
    });

    const phase = this.getCurrentPhase();
    const step = this.getCurrentStep();
    const activeNode = step ? this.nodes[step.nodeId] : null;
    const activeLaneKey = activeNode ? activeNode.lane : null;

    ['A', 'B'].forEach((key) => {
      this.drawLaneBox(key, key === activeLaneKey && this.mode !== 'complete' && this.mode !== 'gameover');
    });

    if (phase && step && activeNode && this.mode !== 'complete' && this.mode !== 'gameover') {
      let progressTag = `${this.stepIndex + 1}/${phase.steps.length}`;
      if (activeNode.type === 'lock') {
        progressTag = `LOCK ${this.lockProgress}/${activeNode.pattern.length}`;
      } else if (phase.id === 2) {
        progressTag = `CASCADE ${this.stepIndex}/${phase.steps.length - 1}`;
      } else if (phase.id === 3) {
        progressTag = `RELAY ${this.stepIndex}/${phase.steps.length}`;
      }

      this.hud.statusLineText
        .setText(`${phase.name} · LANE ${activeLaneKey} · ${activeNode.id} (${activeNode.labelText}) · ${progressTag}`)
        .setColor(activeNode.activePalette.text);

      let prompt = step.playPrompt;
      let promptColor = activeNode.activePalette.text;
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

    Object.values(this.nodes).forEach((node) => {
      this.drawNodeVisuals(node, node.size);

      if (node.done) {
        node.container.setAlpha(node.type === 'lock' ? 0.5 : 0.16);
        node.targetMarker.setAlpha(0);
        node.echoTag.setAlpha(0);
        return;
      }

      const isTarget = activeNode && node.id === activeNode.id && this.mode !== 'complete' && this.mode !== 'gameover';
      const inCurrentPhase = node.phase === this.phaseIndex;
      node.container.setAlpha(isTarget ? 1 : inCurrentPhase ? 0.65 : 0.34);
      node.targetMarker.setAlpha(isTarget && this.mode === 'play' ? 1 : 0);
    });

    if (this.relayOrb) {
      const showOrb = this.phaseIndex === 2 && this.mode !== 'complete' && this.mode !== 'gameover';
      this.relayOrb.setVisible(showOrb);
      if (showOrb && activeNode && this.stepIndex === 0 && !this.tweens.isTweening(this.relayOrb)) {
        this.relayOrb.setPosition(activeNode.baseX, activeNode.baseY);
      }
    }

    this.drawLinks();
  }

  handleKeyboardStrike() {
    this.processStrike(null);
  }

  handlePointerDown(pointer) {
    if (pointer.button !== 0 && pointer.pointerType === 'mouse') return;
    this.processStrike(pointer);
  }

  getDeltaToBeatOffset(beatOffset, elapsed) {
    const currentBar = Math.floor(elapsed / BAR_MS);
    let bestDelta = Infinity;
    for (let bar = Math.max(0, currentBar - 1); bar <= currentBar + 1; bar++) {
      const hitTime = (bar * BAR_BEATS + beatOffset) * BEAT_MS;
      const delta = elapsed - hitTime;
      if (Math.abs(delta) < Math.abs(bestDelta)) {
        bestDelta = delta;
      }
    }
    return bestDelta;
  }

  getNearestDelta(pattern, elapsed) {
    let bestDelta = Infinity;
    for (const offset of pattern) {
      const delta = this.getDeltaToBeatOffset(offset, elapsed);
      if (Math.abs(delta) < Math.abs(bestDelta)) {
        bestDelta = delta;
      }
    }
    return bestDelta;
  }

  getEchoPattern(node) {
    if (node.echoDelay == null) return [];
    return node.pattern.map((p) => (p + node.echoDelay) % BAR_BEATS);
  }

  processStrike(pointer) {
    if (this.mode === 'complete' || this.mode === 'gameover') return;
    if (this.time.now < this.strikeCooldownUntil) return;
    this.strikeCooldownUntil = this.time.now + 140;

    rhythmAudio.unlock();

    const step = this.getCurrentStep();
    if (!step) return;
    const target = this.nodes[step.nodeId];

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
    const echoPattern = this.getEchoPattern(target);
    const echoDelta = echoPattern.length ? this.getNearestDelta(echoPattern, elapsed) : Infinity;

    if (target.type === 'lock') {
      const expectedBeat = target.pattern[this.lockProgress];
      const realDelta = this.getDeltaToBeatOffset(expectedBeat, elapsed);

      if (Math.abs(realDelta) <= ON_BEAT_WINDOW_MS) {
        this.lockProgress += 1;
        if (this.lockProgress >= target.pattern.length) {
          target.activated = true;
          target.done = true;
          target.echoGfx.clear();
          target.echoTag.setAlpha(0);
          const unlocked = this.nodes[target.unlocks];
          if (unlocked) {
            unlocked.locked = false;
            this.spawnShatterParticles(unlocked, 0xffe37e);
          }
          rhythmAudio.playUnlock();
          this.showTimingFeedback('UNLOCKED!', '#7cf0ce', unlocked ? unlocked.id : target.id);
          this.advanceStep();
        } else {
          rhythmAudio.playSwitch();
          this.showTimingFeedback(`LOCK ${this.lockProgress}/${target.pattern.length}`, '#7cf0ce', target.id);
          this.refreshStageState();
        }
        return;
      }

      if (Math.abs(echoDelta) <= ON_BEAT_WINDOW_MS) {
        this.applyMistake('ECHO! IGNORE IT', target.id);
      } else if (realDelta < -ON_BEAT_WINDOW_MS && realDelta >= -NEAR_WINDOW_MS) {
        this.applyMistake('EARLY', target.id);
      } else if (realDelta > ON_BEAT_WINDOW_MS && realDelta <= NEAR_WINDOW_MS) {
        this.applyMistake('LATE', target.id);
      } else {
        this.applyMistake('PHASE RESET', target.id);
      }
      return;
    }

    const realDelta = this.getNearestDelta(target.pattern, elapsed);
    if (Math.abs(realDelta) <= ON_BEAT_WINDOW_MS) {
      target.done = true;
      target.echoGfx.clear();
      target.echoTag.setAlpha(0);
      this.spawnShatterParticles(target, target.activePalette.stroke);
      rhythmAudio.playBreak(this.stepIndex);
      this.showTimingFeedback('ON BEAT', '#7cf0ce', target.id);
      this.advanceStep();
    } else if (Math.abs(echoDelta) <= ON_BEAT_WINDOW_MS) {
      this.applyMistake('ECHO! IGNORE IT', target.id);
    } else if (realDelta < -ON_BEAT_WINDOW_MS && realDelta >= -NEAR_WINDOW_MS) {
      this.applyMistake('EARLY', target.id);
    } else if (realDelta > ON_BEAT_WINDOW_MS && realDelta <= NEAR_WINDOW_MS) {
      this.applyMistake('LATE', target.id);
    } else {
      this.applyMistake('PHASE RESET', target.id);
    }
  }

  applyMistake(label, nodeId) {
    this.lives = Math.max(0, this.lives - 1);
    rhythmAudio.playMiss();

    // Reset only the current phase / chain
    const phase = this.getCurrentPhase();
    if (phase) {
      phase.steps.forEach((s) => {
        const n = this.nodes[s.nodeId];
        if (!n) return;
        n.done = false;
        n.activated = false;
        n.locked = n.initialLocked;
        n.pattern = [...n.initialPattern];
        n.echoDelay = n.initialEchoDelay;
        n.labelText = n.label;
        n.activePalette = { ...n.basePalette };
        this.drawNodeVisuals(n, n.size);
      });
      this.lockProgress = 0;
      this.enterStep(this.phaseIndex, 0);

      if (this.phaseIndex === 2) {
        const startNode = this.nodes[phase.steps[0].nodeId];
        this.moveRelayOrbToNode(startNode, 300);
      }
    }

    this.showTimingFeedback(label, '#ff9ab7', nodeId);
    this.refreshStageState();

    if (this.lives <= 0) {
      this.finishLevel(false, 'OUT OF LIVES');
    }
  }

  advanceStep() {
    this.lockProgress = 0;
    const phase = this.getCurrentPhase();
    if (!phase) return;

    const nextStepIdx = this.stepIndex + 1;
    if (nextStepIdx < phase.steps.length) {
      if (this.phaseIndex === 2) {
        rhythmAudio.playSwitch();
        const nextNode = this.nodes[phase.steps[nextStepIdx].nodeId];
        this.moveRelayOrbToNode(nextNode, 280);
      }
      this.enterStep(this.phaseIndex, nextStepIdx);
      this.refreshStageState();
      return;
    }

    const nextPhaseIdx = this.phaseIndex + 1;
    if (nextPhaseIdx >= PHASES.length) {
      this.phaseIndex = nextPhaseIdx;
      this.refreshStageState();
      this.finishLevel(true, 'PULSE MASTER!');
      return;
    }

    this.enterStep(nextPhaseIdx, 0);
    if (nextPhaseIdx === 2) {
      const startNode = this.nodes[PHASES[2].steps[0].nodeId];
      this.moveRelayOrbToNode(startNode, 10);
    }
    this.refreshStageState();
  }

  spawnShatterParticles(target, color) {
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
        color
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

  spawnCelebrationBurst() {
    if (this.reducedMotion) return;
    const { width, height } = this.scale;
    const colors = [0xffe37e, 0x6de5ff, 0xc09aff, 0xff9ab7, 0x7cf0ce];
    for (let i = 0; i < 24; i++) {
      const angle = (Math.PI * 2 * i) / 24;
      const dist = Phaser.Math.Between(90, 210);
      const spark = this.add.rectangle(
        width / 2,
        height / 2,
        Phaser.Math.Between(7, 12),
        Phaser.Math.Between(7, 12),
        colors[i % colors.length]
      ).setDepth(29);

      this.tweens.add({
        targets: spark,
        x: width / 2 + Math.cos(angle) * dist,
        y: height / 2 + Math.sin(angle) * dist,
        angle: Phaser.Math.Between(-240, 240),
        alpha: 0,
        duration: 850,
        ease: 'Cubic.Out',
        onComplete: () => spark.destroy()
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

  showTimingFeedback(label, color, nodeId) {
    this.hud.timingValue.setText(label).setColor(color);
    const node = nodeId ? this.nodes[nodeId] : null;
    const fxX = node ? node.baseX : this.scale.width / 2;
    const fxY = node ? node.baseY - node.size * 0.85 : this.scale.height * 0.45;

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

  finishLevel(won, reason) {
    this.mode = won ? 'complete' : 'gameover';
    this.refreshStageState();

    if (won) {
      rhythmAudio.playVictory();
      this.spawnCelebrationBurst();
      const secsLeft = Math.max(0, Math.ceil((this.timerDeadline - this.time.now) / 1000));
      this.hud.promptText.setText('ALL 10 LEVELS CONQUERED!').setColor('#7cf0ce');
      this.endOverlay.title.setText('PULSE MASTER!').setColor('#ffe37e');
      this.endOverlay.subtitle.setText(`Final Exam Complete · ${secsLeft}s left · ${this.lives} lives remaining`);
      this.endOverlay.actionBtn.label.setText('PLAY AGAIN');
    } else {
      this.hud.promptText.setText('GAME OVER — TRY AGAIN').setColor('#ff9ab7');
      this.endOverlay.title.setText('GAME OVER').setColor('#ff9ab7');
      this.endOverlay.subtitle.setText(`${reason} · Keep your strikes locked to the 80 BPM pulse.`);
      this.endOverlay.actionBtn.label.setText('TRY AGAIN');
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

  drawEchoVisual(node, echoPulse) {
    node.echoGfx.clear();
    if (echoPulse <= 0) {
      node.echoTag.setAlpha(0);
      return;
    }

    const expand = this.reducedMotion ? 0 : (1 - echoPulse) * node.size * 0.24;
    const size = node.size + expand;
    const half = size / 2;

    node.echoGfx.lineStyle(3, ECHO_COLOR, echoPulse * 0.9);
    if (node.type === 'lock') {
      const r = half * 0.9;
      node.echoGfx.strokePoints([
        { x: 0, y: -r },
        { x: r, y: 0 },
        { x: 0, y: r },
        { x: -r, y: 0 }
      ], true);
    } else {
      const rad = Math.max(9, Math.round(size * 0.15));
      node.echoGfx.strokeRoundedRect(-half, -half, size, size, rad);
    }
    node.echoTag.setAlpha(Math.min(1, echoPulse * 1.4));
  }

  update(time) {
    if (time < this.startTime) return;
    if (this.mode === 'complete' || this.mode === 'gameover') return;

    const remainingMs = Math.max(0, this.timerDeadline - time);
    const secs = Math.ceil(remainingMs / 1000);
    this.hud.timeValue.setText(`${secs}s`);
    this.hud.timeValue.setColor(secs <= 10 ? '#ff9ab7' : '#ffffff');

    if (remainingMs <= 0) {
      this.finishLevel(false, "Time's Up");
      return;
    }

    const elapsed = time - this.startTime;
    const eighthIndex = Math.floor(elapsed / EIGHTH_MS);
    const beatInBarFloat = (elapsed % BAR_MS) / BEAT_MS;
    const beatInBar = Math.floor(beatInBarFloat);

    const step = this.getCurrentStep();
    const activeTarget = step ? this.nodes[step.nodeId] : null;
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

    Object.values(this.nodes).forEach((node) => {
      node.ringGfx.clear();
      if (node.done) return;

      const isCurrent = activeTarget && node.id === activeTarget.id;
      const realPulse = isCurrent ? this.getActivePatternPulse(node.pattern, beatInBarFloat) : 0;
      const echoPulse = isCurrent ? this.getActivePatternPulse(this.getEchoPattern(node), beatInBarFloat) : 0;

      this.drawEchoVisual(node, echoPulse);

      if (realPulse > 0) {
        node.flashGfx.setAlpha(realPulse * 0.95);
        node.container.setScale(this.reducedMotion ? 1 : 1 + realPulse * 0.11);

        if (!this.reducedMotion) {
          const expand = (1 - realPulse) * node.size * 0.28;
          const ringSize = node.size + expand;
          const half = ringSize / 2;
          node.ringGfx.lineStyle(3, 0xffe37e, realPulse * 0.9);
          if (node.type === 'lock') {
            const r = half * 0.9;
            node.ringGfx.strokePoints([
              { x: 0, y: -r },
              { x: r, y: 0 },
              { x: 0, y: r },
              { x: -r, y: 0 }
            ], true);
          } else {
            const rad = Math.max(9, Math.round(ringSize * 0.15));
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
