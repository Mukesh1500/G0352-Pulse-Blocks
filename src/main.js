import { LandingScene } from './scenes/LandingScene.js';
import { Level1Scene } from './scenes/Level1Scene.js';
import { Level2Scene } from './scenes/Level2Scene.js';
import { Level3Scene } from './scenes/Level3Scene.js';
import { Level4Scene } from './scenes/Level4Scene.js';
import { Level5Scene } from './scenes/Level5Scene.js';
import { Level6Scene } from './scenes/Level6Scene.js';
import { Level7Scene } from './scenes/Level7Scene.js';
import { Level8Scene } from './scenes/Level8Scene.js';
import { Level9Scene } from './scenes/Level9Scene.js';
import { Level10Scene } from './scenes/Level10Scene.js';
import { rhythmAudio } from './audio/RhythmAudio.js';

const LEVEL_SCENE_KEYS = [
  'Level1Scene',
  'Level2Scene',
  'Level3Scene',
  'Level4Scene',
  'Level5Scene',
  'Level6Scene',
  'Level7Scene',
  'Level8Scene',
  'Level9Scene',
  'Level10Scene'
];

const startBtn = document.getElementById('start-game-btn');
const levelSelectButtons = [
  { id: 'level-2-btn', sceneKey: 'Level2Scene' },
  { id: 'level-3-btn', sceneKey: 'Level3Scene' },
  { id: 'level-4-btn', sceneKey: 'Level4Scene' },
  { id: 'level-5-btn', sceneKey: 'Level5Scene' },
  { id: 'level-6-btn', sceneKey: 'Level6Scene' },
  { id: 'level-7-btn', sceneKey: 'Level7Scene' },
  { id: 'level-8-btn', sceneKey: 'Level8Scene' },
  { id: 'level-9-btn', sceneKey: 'Level9Scene' },
  { id: 'level-10-btn', sceneKey: 'Level10Scene' }
];
const howToPlayBtn = document.getElementById('how-to-play-btn');
const modalBackdrop = document.getElementById('how-to-play-modal');
const closeModalBtn = document.getElementById('close-modal-btn');
const gotItBtn = document.getElementById('modal-got-it-btn');
const launchStatus = document.getElementById('launch-status');
const blocksSlot = document.getElementById('blocks-slot');

let game = null;
let statusTimer = null;

/**
 * Initializes the Phaser 3 canvas behind the landing page UI.
 */
function initPhaser() {
  if (typeof window.Phaser === 'undefined') {
    return null;
  }

  const config = {
    type: window.Phaser.AUTO,
    parent: 'phaser-stage',
    transparent: true,
    antialias: true,
    resolution: Math.min(window.devicePixelRatio || 1, 2),
    scale: {
      mode: window.Phaser.Scale.RESIZE,
      width: window.innerWidth,
      height: window.innerHeight
    },
    scene: [LandingScene, Level1Scene, Level2Scene, Level3Scene, Level4Scene, Level5Scene, Level6Scene, Level7Scene, Level8Scene, Level9Scene, Level10Scene]
  };

  const phaserGame = new window.Phaser.Game(config);

  const syncBlocksLayout = () => {
    const landingScene = phaserGame.scene.getScene('LandingScene');
    if (landingScene && landingScene.scene.isActive()) {
      landingScene.syncLayout();
    }
  };

  if (blocksSlot && typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(syncBlocksLayout);
    observer.observe(blocksSlot);
  }

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(syncBlocksLayout);
  }

  return phaserGame;
}

/**
 * Opens the How To Play modal with accessible focus management.
 */
function openHowToPlayModal() {
  modalBackdrop.hidden = false;
  howToPlayBtn.setAttribute('aria-expanded', 'true');
  closeModalBtn.focus();
}

/**
 * Closes the How To Play modal and restores focus to the trigger button.
 */
function closeHowToPlayModal() {
  if (modalBackdrop.hidden) return;
  modalBackdrop.hidden = true;
  howToPlayBtn.setAttribute('aria-expanded', 'false');
  howToPlayBtn.focus();
}

/**
 * Entry point hook for transitioning from the landing page into gameplay.
 * Future gameplay scenes (e.g., LevelSelectScene / Level1Scene) can register
 * via `window.PulseBlocks.onStartGame` or listen for `pulseblocks:start`.
 * @param {string} sceneKey - Phaser scene key to launch.
 */
function startSceneByKey(sceneKey) {
  rhythmAudio.unlock();

  const landingScene = game ? game.scene.getScene('LandingScene') : null;
  if (landingScene && landingScene.scene.isActive()) {
    landingScene.triggerStartPulse();
  }

  const startEvent = new CustomEvent('pulseblocks:start', {
    cancelable: true,
    detail: { game, nextSceneKey: sceneKey }
  });
  const shouldContinueDefault = window.dispatchEvent(startEvent);

  if (sceneKey === 'Level1Scene' && typeof window.PulseBlocks.onStartGame === 'function') {
    window.PulseBlocks.onStartGame({ game, landingScene });
    return;
  }

  if (shouldContinueDefault && game) {
    document.body.classList.add('in-game');
    if (game.scene.isActive('LandingScene')) {
      game.scene.stop('LandingScene');
    }
    game.scene.start(sceneKey);
  } else if (shouldContinueDefault && launchStatus) {
    launchStatus.textContent = 'Phaser failed to initialize. Please serve over HTTP.';
    launchStatus.classList.add('is-visible');
    window.clearTimeout(statusTimer);
    statusTimer = window.setTimeout(() => {
      launchStatus.classList.remove('is-visible');
    }, 3200);
  }
}

/**
 * Starts the campaign from Level 1.
 */
function handleStartGame() {
  startSceneByKey('Level1Scene');
}

window.addEventListener('pulseblocks:return-title', () => {
  if (game) {
    LEVEL_SCENE_KEYS.forEach((sceneKey) => {
      if (game.scene.isActive(sceneKey)) {
        game.scene.stop(sceneKey);
      }
    });
  }
  document.body.classList.remove('in-game');
  if (game) {
    game.scene.start('LandingScene');
  }
});

window.PulseBlocks = {
  get game() {
    return game;
  },
  onStartGame: null,
  startGame: handleStartGame
};

startBtn.addEventListener('click', handleStartGame);
levelSelectButtons.forEach(({ id, sceneKey }) => {
  const btn = document.getElementById(id);
  if (btn) {
    btn.addEventListener('click', () => startSceneByKey(sceneKey));
  }
});
howToPlayBtn.addEventListener('click', openHowToPlayModal);
closeModalBtn.addEventListener('click', closeHowToPlayModal);
gotItBtn.addEventListener('click', closeHowToPlayModal);

modalBackdrop.addEventListener('click', (event) => {
  if (event.target === modalBackdrop) {
    closeHowToPlayModal();
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !modalBackdrop.hidden) {
    closeHowToPlayModal();
  }
});

game = initPhaser();
