// Boot and the one loop. Input is polled every fixed 1/60 s step, the world
// advances in those steps (several in a slow frame, none in a fast one, with
// slow-motion and hitstop scaling the step), and the renderer paints the
// result. Screens: title (attract mode), play, paused, game over.
// ?seed=N fixes the run. ?shot=menu|play|boss|over stages a screenshot
// scene from the real simulation and sets window.__shotReady when painted.

import { BEST_KEY, STEP, VIEW_H, VIEW_W } from './config.js';
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const audio = createAudio();
const world = createWorld(createRandom(seed), audio);
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function announce(message) {
  if (status) status.textContent = message;
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, scene.isNewBest);
    painted += 1;
    if (painted < 3) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, VIEW_W, VIEW_H);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let isNewBest = false;
  let accumulator = 0;
  let last = performance.now();

  world.startDemo();

  function startGame() {
    audio.unlock();
    world.reset();
    accumulator = 0;
    isNewBest = false;
    screen = SCREEN_PLAY;
    audio.startMusic();
    audio.uiConfirm();
    announce('Playing. Wave 1. Match your prism colour to the enemy shield.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    isNewBest = world.state.score > best;
    if (isNewBest) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Game over. Final score ${world.state.score}. Wave ${world.state.wave}. Best ${best}.`);
  }

  function readActions() {
    let colorSet = -1;
    if (input.consume('Digit1')) colorSet = 0;
    if (input.consume('Digit2')) colorSet = 1;
    if (input.consume('Digit3')) colorSet = 2;
    let cycle = 0;
    if (input.consume('KeyQ')) cycle -= 1;
    if (input.consume('KeyE')) cycle += 1;
    if (input.consume('CycleNext')) cycle += 1;
    const wheel = input.takeWheel();
    if (wheel !== 0) cycle += Math.sign(wheel);
    return {
      colorSet,
      cycle,
      dash: input.consume('Dash') || input.consume('ShiftLeft') || input.consume('ShiftRight'),
      bomb: input.consume('KeyB') || input.consume('KeyX'),
    };
  }

  function handleScreenKeys() {
    if (input.consume('KeyM')) {
      audio.setMuted(!audio.isMuted());
      announce(audio.isMuted() ? 'Sound off.' : 'Sound on.');
    }
    // Drain this frame's screen keys up front. A Confirm pressed during play
    // (every mouse click adds one) must never linger and fire later on the
    // pause or game-over screen, so each frame consumes them exactly once
    // and only the current screen acts on them.
    const confirm = input.consume('Confirm');
    const pauseKey = input.consume('KeyP') || input.consume('Escape');
    if (screen === SCREEN_TITLE) {
      if (confirm) startGame();
      return;
    }
    if (screen === SCREEN_PLAY) {
      if (pauseKey) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      }
      return;
    }
    if (screen === SCREEN_PAUSED) {
      if (pauseKey) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      } else if (confirm) {
        startGame();
      }
      return;
    }
    if (screen === SCREEN_OVER) {
      if (confirm) startGame();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    handleScreenKeys();

    if (screen === SCREEN_TITLE) {
      accumulator += elapsed;
      while (accumulator >= STEP) {
        accumulator -= STEP;
        world.update(STEP, STEP, input.poll(), { dash: false, bomb: false, colorSet: -1, cycle: 0 });
      }
    } else if (screen === SCREEN_PLAY) {
      accumulator += elapsed;
      while (accumulator >= STEP) {
        accumulator -= STEP;
        const scale = world.state.slowmoT > 0 ? 0.32 : 1;
        world.update(STEP * scale, STEP, input.poll(), readActions());
        if (world.state.gameOver) {
          endGame();
          break;
        }
      }
    } else if (screen === SCREEN_OVER) {
      // Let the wreckage keep drifting behind the game-over panel.
      accumulator += elapsed;
      while (accumulator >= STEP) {
        accumulator -= STEP;
        world.update(STEP, STEP, input.poll(), { dash: false, bomb: false, colorSet: -1, cycle: 0 });
      }
    }

    audio.tick();
    renderer.draw(world.state, screen, best, isNewBest);
  }

  // Headless playtest and debugging surface: the real world, screens and
  // input, so tests drive the same code a player does.
  window.__prism = {
    world,
    input,
    audio,
    getScreen: () => screen,
    getBest: () => best,
    startGame,
    version: 'prism-defender-1',
  };

  announce('Prism Defender. Press Enter to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
