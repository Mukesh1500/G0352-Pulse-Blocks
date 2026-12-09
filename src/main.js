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
const level2Btn = document.getElementById('level-2-btn');
const level3Btn = document.getElementById('level-3-btn');
const level4Btn = document.getElementById('level-4-btn');
const level5Btn = document.getElementById('level-5-btn');
const level6Btn = document.getElementById('level-6-btn');
const level7Btn = document.getElementById('level-7-btn');
const level8Btn = document.getElementById('level-8-btn');
const level9Btn = document.getElementById('level-9-btn');
const level10Btn = document.getElementById('level-10-btn');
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

function handleStartGame() {
  startSceneByKey('Level1Scene');
}

window.addEventListener('pulseblocks:return-title', () => {
  if (game && game.scene.isActive('Level1Scene')) {
    game.scene.stop('Level1Scene');
  }
  if (game && game.scene.isActive('Level2Scene')) {
    game.scene.stop('Level2Scene');
  }
  if (game && game.scene.isActive('Level3Scene')) {
    game.scene.stop('Level3Scene');
  }
  if (game && game.scene.isActive('Level4Scene')) {
    game.scene.stop('Level4Scene');
  }
  if (game && game.scene.isActive('Level5Scene')) {
    game.scene.stop('Level5Scene');
  }
  if (game && game.scene.isActive('Level6Scene')) {
    game.scene.stop('Level6Scene');
  }
  if (game && game.scene.isActive('Level7Scene')) {
    game.scene.stop('Level7Scene');
  }
  if (game && game.scene.isActive('Level8Scene')) {
    game.scene.stop('Level8Scene');
  }
  if (game && game.scene.isActive('Level9Scene')) {
    game.scene.stop('Level9Scene');
  }
  if (game && game.scene.isActive('Level10Scene')) {
    game.scene.stop('Level10Scene');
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
if (level2Btn) {
  level2Btn.addEventListener('click', () => startSceneByKey('Level2Scene'));
}
if (level3Btn) {
  level3Btn.addEventListener('click', () => startSceneByKey('Level3Scene'));
}
if (level4Btn) {
  level4Btn.addEventListener('click', () => startSceneByKey('Level4Scene'));
}
if (level5Btn) {
  level5Btn.addEventListener('click', () => startSceneByKey('Level5Scene'));
}
if (level6Btn) {
  level6Btn.addEventListener('click', () => startSceneByKey('Level6Scene'));
}
if (level7Btn) {
  level7Btn.addEventListener('click', () => startSceneByKey('Level7Scene'));
}
if (level8Btn) {
  level8Btn.addEventListener('click', () => startSceneByKey('Level8Scene'));
}
if (level9Btn) {
  level9Btn.addEventListener('click', () => startSceneByKey('Level9Scene'));
}
if (level10Btn) {
  level10Btn.addEventListener('click', () => startSceneByKey('Level10Scene'));
}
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
