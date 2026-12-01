// Deterministic screenshot staging. Each scene is built from the game's own
// simulation — real enemies, real bullets, real particles, the real HUD —
// then stepped forward with a scripted pilot so the captured frame is a
// genuine mid-action render, never a mockup. ?shot=menu|play|boss|over
// with &seed=N selects the scene; main.js paints it and flags readiness.

import { STEP, VIEW_H, VIEW_W } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

function scriptedInput(aimX, aimY, firing = true) {
  return { moveX: 0.25, moveY: -0.1, aimX, aimY, firing, mouseSeen: true };
}
const IDLE_ACTIONS = { dash: false, bomb: false, colorSet: -1, cycle: 0 };

function stepWorld(world, steps, aimAt) {
  for (let i = 0; i < steps; i++) {
    const target = aimAt(world.state);
    world.update(STEP, STEP, scriptedInput(target.x, target.y), IDLE_ACTIONS);
  }
}

function stageMenu(world) {
  world.startDemo();
  stepWorld(world, 70, () => ({ x: VIEW_W / 2, y: 200 }));
  return { screen: SCREEN_TITLE, best: 128450, isNewBest: false };
}

function stagePlay(world) {
  world.reset();
  const s = world.state;
  s.wave = 3;
  s.spawnQueue = [];
  s.wavePhase = 'active';
  s.bannerT = 0;
  s.score = 48250;
  s.nextExtraAt = 75000;
  s.kills = 47;
  s.lives = 3;
  s.bombs = 2;
  world.setCombo(10); // x6 multiplier on the HUD
  s.player.x = 620;
  s.player.y = 530;
  s.player.color = 1; // MAGENTA cannon
  s.player.spreadT = 7;
  s.player.shieldT = 9;

  const weaver = world.spawnEnemy('weaver', { x: 500, y: 235, color: 1 });
  world.spawnEnemy('dart', { x: 770, y: 195, color: 0 });
  world.spawnEnemy('tank', { x: 985, y: 305, color: 2 });
  world.spawnEnemy('splitter', { x: 295, y: 330, color: 0 });
  world.spawnEnemy('dart', { x: 885, y: 435, color: 2 });
  world.spawnEnemy('weaver', { x: 405, y: 150, color: 0 });
  world.spawnEnemy('carrier', { x: 155, y: 205, color: 1 });
  // A magenta dart in the line of fire: it dies during staging, so the frame
  // catches a real shield-shatter explosion and its score popup.
  world.spawnEnemy('dart', { x: 560, y: 360, color: 1 });
  world.spawnPowerup(545, 445, 'rapid');
  world.spawnEnemyBullet(985, 305, 2.4, 205);
  world.spawnEnemyBullet(985, 305, 3.1, 205);
  world.spawnEnemyBullet(405, 150, 1.2, 265);

  stepWorld(world, 34, (state) => {
    const target = state.enemies.find((e) => e.shield === 1 && e.type === 'dart') || weaver;
    return { x: target.x, y: target.y };
  });
  // A fresh shield-shatter beside the core so the frame catches sparks and
  // the shockwave at full strength, not their tail.
  world.explode(715, 300, '#f0abfc', true);
  world.floater(715, 262, '+300', '#fde68a', 24);
  stepWorld(world, 5, () => ({ x: weaver.x, y: weaver.y }));
  s.bannerT = 0;
  return { screen: SCREEN_PLAY, best: 128450, isNewBest: false };
}

function stageBoss(world) {
  world.reset();
  const s = world.state;
  s.wave = 5;
  s.spawnQueue = [];
  s.wavePhase = 'active';
  s.bannerT = 0;
  s.score = 96500;
  s.kills = 89;
  s.lives = 2;
  s.bombs = 1;
  world.setCombo(6); // x4
  s.player.x = 640;
  s.player.y = 545;
  s.player.color = 1;
  s.player.rapidT = 6;

  const boss = world.spawnEnemy('boss', { x: 640, y: 212, color: 1 });
  boss.hp = 41;
  boss.pattern = 2; // next pattern tick fires the radial ring
  boss.patternT = 0.35;
  boss.shieldT = 3.4;
  world.spawnEnemy('dart', { x: 430, y: 320, color: 0 });
  world.spawnEnemy('dart', { x: 855, y: 315, color: 2 });
  world.spawnEnemy('weaver', { x: 240, y: 400, color: 2 });
  world.spawnEnemy('weaver', { x: 1030, y: 385, color: 0 });
  for (let ring = 0; ring < 2; ring++) {
    const radius = ring === 0 ? 95 : 165;
    const count = ring === 0 ? 14 : 18;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + ring * 0.35;
      world.spawnEnemyBullet(640 + Math.cos(a) * radius, 212 + Math.sin(a) * radius, a, 195);
    }
  }

  stepWorld(world, 34, () => ({ x: boss.x, y: boss.y }));
  world.burst(boss.x - 40, boss.y + 30, '#f0abfc', 16, 240, 0.45, 3);
  world.floater(505, 250, '+150', '#ffffff', 21);
  s.bannerT = 0;
  return { screen: SCREEN_PLAY, best: 128450, isNewBest: false };
}

function stageOver(world) {
  world.reset();
  const s = world.state;
  s.wave = 7;
  s.spawnQueue = [];
  s.wavePhase = 'active';
  s.bannerT = 0;
  s.score = 128450;
  s.kills = 143;
  s.lives = 0;
  s.bombs = 0;
  s.comboMult = 1;
  s.comboChain = 0;
  s.player.x = 640;
  s.player.y = 470;
  s.player.alive = false;
  s.gameOver = true;
  world.spawnEnemy('tank', { x: 185, y: 255, color: 2 });
  world.spawnEnemy('weaver', { x: 1095, y: 240, color: 1 });
  world.spawnEnemy('dart', { x: 1040, y: 480, color: 0 });
  world.spawnEnemy('splitter', { x: 225, y: 485, color: 0 });
  world.explode(640, 470, '#f8fafc', true);
  world.burst(640, 470, '#f0abfc', 22, 280, 0.8, 3.2);
  stepWorld(world, 28, () => ({ x: VIEW_W / 2, y: 200 }));
  return { screen: SCREEN_OVER, best: 128450, isNewBest: true };
}

export function stageShot(name, world) {
  if (name === 'menu') return stageMenu(world);
  if (name === 'boss') return stageBoss(world);
  if (name === 'over') return stageOver(world);
  return stagePlay(world);
}
