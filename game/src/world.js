// The simulation: player ship, prism cannon, five enemy kinds plus the
// dreadnought, the wave director, colour-matched shield combat, combo
// scoring, power-ups, bombs and dashes. Pure state + fixed-step updates;
// render.js only reads what is here. Colour is the weapon: a bullet whose
// prism colour matches an enemy's shield ring damages it and feeds the
// combo, any other colour sparks off harmlessly.

import {
  COMBO, ENEMIES, PLAYER, POWERUPS, POWERUP_DROP_CHANCE, POWERUP_WEIGHTS,
  PRISM, VIEW_H, VIEW_W, bossHpForWave, waveClearBonus, waveComposition,
} from './config.js';

const ARENA = { left: 26, right: VIEW_W - 26, top: 84, bottom: VIEW_H - 24 };
const TAU = Math.PI * 2;

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}
function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

export function createWorld(rng, audio) {
  const state = {
    time: 0,
    score: 0,
    lives: PLAYER.startLives,
    bombs: PLAYER.startBombs,
    wave: 1,
    kills: 0,
    comboChain: 0,
    comboMult: 1,
    comboTimer: 0,
    nextExtraAt: PLAYER.extraLifeEvery,
    gameOver: false,
    demo: true,
    shake: 0,
    flash: 0,
    hitstop: 0,
    slowmoT: 0,
    bannerText: '',
    bannerSub: '',
    bannerT: 0,
    wavePhase: 'banner',
    phaseT: 0,
    spawnQueue: [],
    spawnT: 0,
    boss: null,
    core: { x: VIEW_W / 2, y: 340, pulse: 0 },
    player: freshPlayer(),
    bullets: [],
    ebullets: [],
    enemies: [],
    particles: [],
    floaters: [],
    shockwaves: [],
    powerups: [],
    afterimages: [],
    stats: { shotsFired: 0, matchingHits: 0, bounces: 0, bombsUsed: 0, dashes: 0, powerupsTaken: 0 },
  };

  function freshPlayer() {
    return {
      x: VIEW_W / 2, y: VIEW_H - 140, vx: 0, vy: 0,
      angle: -Math.PI / 2, color: 0, alive: true,
      fireCd: 0, invuln: 0, dashT: 0, dashCd: 0, dashDx: 0, dashDy: -1,
      spreadT: 0, rapidT: 0, shieldT: 0, thrust: 0, muzzle: 0,
    };
  }

  function reset() {
    state.time = 0;
    state.score = 0;
    state.lives = PLAYER.startLives;
    state.bombs = PLAYER.startBombs;
    state.kills = 0;
    state.comboChain = 0;
    state.comboMult = 1;
    state.comboTimer = 0;
    state.nextExtraAt = PLAYER.extraLifeEvery;
    state.gameOver = false;
    state.demo = false;
    state.shake = 0;
    state.flash = 0;
    state.hitstop = 0;
    state.slowmoT = 0;
    state.boss = null;
    state.player = freshPlayer();
    state.bullets = [];
    state.ebullets = [];
    state.enemies = [];
    state.particles = [];
    state.floaters = [];
    state.shockwaves = [];
    state.powerups = [];
    state.afterimages = [];
    state.stats = { shotsFired: 0, matchingHits: 0, bounces: 0, bombsUsed: 0, dashes: 0, powerupsTaken: 0 };
    startWave(1);
  }

  function banner(text, sub, seconds = 1.6) {
    state.bannerText = text;
    state.bannerSub = sub;
    state.bannerT = seconds;
  }

  function startWave(wave) {
    state.wave = wave;
    state.spawnQueue = buildGroups(waveComposition(wave));
    state.spawnT = 0.4;
    state.wavePhase = 'banner';
    state.phaseT = wave % 5 === 0 ? 2.0 : 1.5;
    if (wave % 5 === 0) {
      banner('WARNING', 'DREADNOUGHT APPROACHING', 2.0);
      audio.bossWarning();
    } else {
      banner(`WAVE ${wave}`, wave === 1 ? 'MATCH YOUR COLOUR TO THEIR SHIELD' : 'SURVIVE', 1.5);
      audio.waveSting();
    }
  }

  function buildGroups(orders) {
    const groups = [];
    let i = 0;
    while (i < orders.length) {
      const order = orders[i];
      if (order.formation === 'vee') {
        const group = [];
        while (i < orders.length && orders[i].formation === 'vee' && group.length < 5) group.push(orders[i++]);
        groups.push({ kind: 'vee', orders: group });
      } else if (order.formation === 'ring') {
        const group = [];
        while (i < orders.length && orders[i].formation === 'ring' && group.length < 8) group.push(orders[i++]);
        groups.push({ kind: 'ring', orders: group });
      } else {
        groups.push({ kind: order.formation, orders: [order] });
        i += 1;
      }
    }
    return groups;
  }

  function edgePoint() {
    const p = state.player;
    for (let tries = 0; tries < 12; tries++) {
      const side = rng.int(0, 3);
      let x;
      let y;
      if (side === 0) { x = rng.range(ARENA.left, ARENA.right); y = ARENA.top - 30; }
      else if (side === 1) { x = ARENA.right + 30; y = rng.range(ARENA.top, ARENA.bottom); }
      else if (side === 2) { x = rng.range(ARENA.left, ARENA.right); y = ARENA.bottom + 30; }
      else { x = ARENA.left - 30; y = rng.range(ARENA.top, ARENA.bottom); }
      if (dist2(x, y, p.x, p.y) > 280 * 280) return { x, y };
    }
    return { x: VIEW_W / 2, y: ARENA.top - 30 };
  }

  function spawnEnemy(type, opts = {}) {
    const spec = ENEMIES[type];
    const pos = opts.x !== undefined ? { x: opts.x, y: opts.y } : edgePoint();
    const hp = type === 'boss' ? bossHpForWave(state.wave) : spec.hp;
    const enemy = {
      type,
      x: pos.x, y: pos.y, vx: 0, vy: 0,
      hp, maxHp: hp,
      shield: opts.color !== undefined ? opts.color : rng.int(0, 2),
      radius: spec.radius,
      t: rng.range(0, TAU),
      fireT: rng.range(0.8, 1.6),
      launchT: rng.range(1.5, 3),
      patternT: 1.6,
      pattern: 0,
      shieldT: ENEMIES.boss.shieldEvery,
      shieldFlash: 0,
      flashWhite: 0,
      spawnT: 0.35,
      angle: 0,
      wanderX: pos.x, wanderY: pos.y,
    };
    state.enemies.push(enemy);
    burst(pos.x, pos.y, PRISM[enemy.shield].main, 8, 120, 0.3, 2.4);
    if (type === 'boss') state.boss = enemy;
    return enemy;
  }

  function releaseGroup(group) {
    const p = state.player;
    if (group.kind === 'vee') {
      const cx = rng.range(300, VIEW_W - 300);
      const offsets = [[0, 0], [-46, -34], [46, -34], [-92, -68], [92, -68]];
      group.orders.forEach((order, idx) => {
        const o = offsets[idx % offsets.length];
        spawnEnemy(order.type, { x: cx + o[0], y: ARENA.top - 20 + o[1] });
      });
    } else if (group.kind === 'ring') {
      group.orders.forEach((order, idx) => {
        const a = (idx / group.orders.length) * TAU + state.time;
        spawnEnemy(order.type, { x: p.x + Math.cos(a) * 330, y: p.y + Math.sin(a) * 260 });
      });
    } else {
      for (const order of group.orders) spawnEnemy(order.type);
    }
  }

  function spawnEnemyBullet(x, y, angle, speed) {
    state.ebullets.push({
      x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, r: 5.5, life: 7,
    });
  }

  function burst(x, y, color, count, speed, life, size) {
    for (let i = 0; i < count; i++) {
      if (state.particles.length > 650) return;
      const a = rng.angle();
      const v = rng.range(speed * 0.25, speed);
      state.particles.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        life: rng.range(life * 0.4, life), maxLife: life,
        size: rng.range(size * 0.5, size * 1.4), color, drag: 2.2,
      });
    }
  }

  function explode(x, y, color, big) {
    burst(x, y, color, big ? 46 : 20, big ? 380 : 260, big ? 0.9 : 0.6, big ? 4 : 3);
    burst(x, y, '#ffffff', big ? 14 : 6, big ? 240 : 170, 0.35, 2.2);
    state.shockwaves.push({ x, y, r: 6, maxR: big ? 150 : 64, life: 0.4, maxLife: 0.4, color, width: big ? 5 : 3 });
    state.shake = Math.min(state.shake + (big ? 13 : 4.5), 20);
  }

  function floater(x, y, text, color, size = 21) {
    state.floaters.push({ x, y, vy: -46, life: 1.05, maxLife: 1.05, text, color, size });
  }

  function addScore(points, x, y, useCombo = true) {
    const gained = useCombo ? points * state.comboMult : points;
    state.score += gained;
    if (x !== undefined) floater(x, y, `+${gained}`, useCombo && state.comboMult > 1 ? '#fde68a' : '#ffffff', useCombo && state.comboMult >= 4 ? 26 : 20);
    while (state.score >= state.nextExtraAt) {
      state.nextExtraAt += PLAYER.extraLifeEvery;
      state.lives += 1;
      floater(state.player.x, state.player.y - 34, '1UP', '#f87171', 30);
      audio.extraLife();
    }
    return gained;
  }

  function registerMatchingKill(enemy) {
    state.comboChain += 1;
    const newMult = Math.min(COMBO.maxMult, 1 + Math.floor(state.comboChain / COMBO.killsPerStep));
    if (newMult > state.comboMult) {
      state.comboMult = newMult;
      floater(state.player.x, state.player.y - 40, `x${newMult} COMBO!`, PRISM[state.player.color].bright, 28);
    }
    state.comboTimer = COMBO.window;
  }

  function pickPowerupKind() {
    const total = POWERUP_WEIGHTS.reduce((sum, [, w]) => sum + w, 0);
    let roll = rng.range(0, total);
    for (const [kind, w] of POWERUP_WEIGHTS) {
      roll -= w;
      if (roll <= 0) return kind;
    }
    return 'spread';
  }

  function spawnPowerup(x, y, kind = pickPowerupKind()) {
    state.powerups.push({ x, y, vx: rng.range(-24, 24), vy: rng.range(-10, 30), kind, t: 0, life: 9 });
  }

  function killEnemy(enemy, byBomb = false) {
    enemy.dead = true;
    state.kills += 1;
    const spec = ENEMIES[enemy.type];
    const color = PRISM[enemy.shield].main;
    if (!byBomb) registerMatchingKill(enemy);
    addScore(spec.score, enemy.x, enemy.y - enemy.radius);
    explode(enemy.x, enemy.y, color, enemy.type === 'tank' || enemy.type === 'boss' || enemy.type === 'carrier');
    audio.explosion(enemy.type === 'boss' || enemy.type === 'tank');
    if (enemy.type === 'splitter') {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU + enemy.t;
        const mini = spawnEnemy('mini', { x: enemy.x + Math.cos(a) * 14, y: enemy.y + Math.sin(a) * 14, color: enemy.shield });
        mini.vx = Math.cos(a) * 190;
        mini.vy = Math.sin(a) * 190;
      }
    }
    if (enemy.type === 'boss') {
      state.boss = null;
      state.hitstop = 0.22;
      state.flash = 0.55;
      state.slowmoT = 0.6;
      banner('DREADNOUGHT DESTROYED', `+${spec.score * state.comboMult}`, 2.0);
      spawnPowerup(enemy.x - 30, enemy.y, 'bomb');
      spawnPowerup(enemy.x + 30, enemy.y, 'life');
    } else {
      const chance = enemy.type === 'mini' ? POWERUP_DROP_CHANCE * 0.4 : POWERUP_DROP_CHANCE;
      if (rng.chance(chance)) spawnPowerup(enemy.x, enemy.y);
    }
  }

  function damageEnemy(enemy, colorIndex) {
    if (colorIndex !== enemy.shield) {
      state.stats.bounces += 1;
      enemy.flashWhite = 0.14;
      burst(enemy.x, enemy.y, '#e5e7eb', 5, 150, 0.22, 2);
      audio.shieldBounce();
      return 'bounce';
    }
    state.stats.matchingHits += 1;
    enemy.hp -= 1;
    enemy.shieldFlash = 0.18;
    state.comboTimer = Math.max(state.comboTimer, 1.4);
    burst(enemy.x, enemy.y, PRISM[colorIndex].main, 7, 210, 0.3, 2.6);
    audio.shieldHit(state.comboMult);
    if (enemy.hp <= 0) {
      killEnemy(enemy);
      return 'kill';
    }
    return 'hit';
  }

  function hitPlayer() {
    const p = state.player;
    if (!p.alive || p.invuln > 0 || p.dashT > 0 || state.gameOver) return false;
    if (p.shieldT > 0) {
      p.shieldT = 0;
      p.invuln = 1.1;
      state.shockwaves.push({ x: p.x, y: p.y, r: 10, maxR: 70, life: 0.35, maxLife: 0.35, color: '#60a5fa', width: 4 });
      floater(p.x, p.y - 30, 'SHIELD DOWN', '#93c5fd', 20);
      audio.shieldBounce();
      return true;
    }
    state.lives -= 1;
    state.comboChain = 0;
    state.comboMult = 1;
    state.comboTimer = 0;
    explode(p.x, p.y, '#f8fafc', true);
    burst(p.x, p.y, PRISM[p.color].main, 26, 300, 0.8, 3.4);
    audio.playerHit();
    state.slowmoT = 0.5;
    state.flash = 0.3;
    state.ebullets = [];
    if (state.lives > 0) {
      p.x = VIEW_W / 2;
      p.y = VIEW_H - 140;
      p.vx = 0;
      p.vy = 0;
      p.invuln = PLAYER.respawnInvuln;
      p.spreadT = 0;
      p.rapidT = 0;
      floater(p.x, p.y - 36, 'SHIP LOST', '#fca5a5', 24);
    } else {
      p.alive = false;
      state.gameOver = true;
      audio.gameOver();
      audio.stopMusic();
    }
    return true;
  }

  function useBomb() {
    if (state.bombs <= 0 || !state.player.alive) return false;
    state.bombs -= 1;
    state.stats.bombsUsed += 1;
    state.flash = 0.7;
    state.shake = 20;
    const p = state.player;
    state.shockwaves.push({ x: p.x, y: p.y, r: 20, maxR: 980, life: 0.7, maxLife: 0.7, color: '#fde68a', width: 8 });
    for (const b of state.ebullets) burst(b.x, b.y, '#fca5a5', 2, 90, 0.25, 2);
    state.ebullets = [];
    for (const enemy of [...state.enemies]) {
      if (enemy.type === 'boss') {
        enemy.hp -= 14;
        enemy.shieldFlash = 0.3;
        burst(enemy.x, enemy.y, '#fde68a', 24, 320, 0.5, 3.4);
        if (enemy.hp <= 0) killEnemy(enemy, true);
      } else {
        killEnemy(enemy, true);
      }
    }
    audio.bomb();
    return true;
  }

  function setColor(index) {
    const p = state.player;
    const next = ((index % 3) + 3) % 3;
    if (next !== p.color) {
      p.color = next;
      burst(p.x, p.y, PRISM[next].main, 6, 130, 0.25, 2.2);
    }
  }

  function fireBullets() {
    const p = state.player;
    const rate = p.rapidT > 0 ? PLAYER.rapidFireRate : PLAYER.fireRate;
    p.fireCd = 1 / rate;
    p.muzzle = 0.06;
    const angles = p.spreadT > 0 ? [p.angle - 0.21, p.angle, p.angle + 0.21] : [p.angle];
    for (const a of angles) {
      state.bullets.push({
        x: p.x + Math.cos(a) * 20, y: p.y + Math.sin(a) * 20,
        vx: Math.cos(a) * PLAYER.bulletSpeed + p.vx * 0.25,
        vy: Math.sin(a) * PLAYER.bulletSpeed + p.vy * 0.25,
        color: p.color, r: 5, life: PLAYER.bulletLife,
      });
      state.stats.shotsFired += 1;
    }
    p.vx -= Math.cos(p.angle) * 14;
    p.vy -= Math.sin(p.angle) * 14;
    audio.laser(p.color);
  }

  function updatePlayer(dt, input, actions) {
    const p = state.player;
    if (!p.alive) return;
    if (actions.colorSet >= 0) setColor(actions.colorSet);
    if (actions.cycle !== 0) setColor(p.color + actions.cycle);

    if (input.mouseSeen) p.angle = Math.atan2(input.aimY - p.y, input.aimX - p.x);
    else if (input.moveX !== 0 || input.moveY !== 0) p.angle = Math.atan2(input.moveY, input.moveX);

    p.dashCd = Math.max(0, p.dashCd - dt);
    p.invuln = Math.max(0, p.invuln - dt);
    p.spreadT = Math.max(0, p.spreadT - dt);
    p.rapidT = Math.max(0, p.rapidT - dt);
    p.shieldT = Math.max(0, p.shieldT - dt);
    p.muzzle = Math.max(0, p.muzzle - dt);
    p.fireCd -= dt;

    if (actions.dash && p.dashCd <= 0 && p.dashT <= 0) {
      const hasMove = input.moveX !== 0 || input.moveY !== 0;
      p.dashDx = hasMove ? input.moveX : Math.cos(p.angle);
      p.dashDy = hasMove ? input.moveY : Math.sin(p.angle);
      p.dashT = PLAYER.dashTime;
      p.dashCd = PLAYER.dashCooldown;
      state.stats.dashes += 1;
      audio.dash();
    }
    if (actions.bomb) useBomb();

    if (p.dashT > 0) {
      p.dashT -= dt;
      p.vx = p.dashDx * PLAYER.dashSpeed;
      p.vy = p.dashDy * PLAYER.dashSpeed;
      state.afterimages.push({ x: p.x, y: p.y, angle: p.angle, color: p.color, life: 0.28, maxLife: 0.28 });
      burst(p.x, p.y, PRISM[p.color].main, 2, 60, 0.3, 2.4);
    } else {
      p.vx += input.moveX * PLAYER.accel * dt;
      p.vy += input.moveY * PLAYER.accel * dt;
      const damp = Math.exp(-PLAYER.friction * dt);
      p.vx *= damp;
      p.vy *= damp;
      const speed = Math.hypot(p.vx, p.vy);
      if (speed > PLAYER.maxSpeed) {
        p.vx = (p.vx / speed) * PLAYER.maxSpeed;
        p.vy = (p.vy / speed) * PLAYER.maxSpeed;
      }
    }
    p.x = clamp(p.x + p.vx * dt, ARENA.left, ARENA.right);
    p.y = clamp(p.y + p.vy * dt, ARENA.top, ARENA.bottom);
    p.thrust = Math.hypot(p.vx, p.vy) / PLAYER.maxSpeed;
    if (p.thrust > 0.15 && rng.chance(0.75)) {
      const back = p.angle + Math.PI + rng.range(-0.25, 0.25);
      state.particles.push({
        x: p.x + Math.cos(back) * 14, y: p.y + Math.sin(back) * 14,
        vx: Math.cos(back) * rng.range(90, 170) + p.vx * 0.3,
        vy: Math.sin(back) * rng.range(90, 170) + p.vy * 0.3,
        life: rng.range(0.2, 0.42), maxLife: 0.42, size: rng.range(2, 4.2),
        color: rng.chance(0.6) ? PRISM[p.color].main : '#fdba74', drag: 1.4,
      });
    }

    if (input.firing && p.fireCd <= 0) fireBullets();
  }

  function steer(enemy, tx, ty, dt, accel, maxSpeed) {
    const dx = tx - enemy.x;
    const dy = ty - enemy.y;
    const len = Math.hypot(dx, dy) || 1;
    enemy.vx += (dx / len) * accel * dt;
    enemy.vy += (dy / len) * accel * dt;
    const speed = Math.hypot(enemy.vx, enemy.vy);
    if (speed > maxSpeed) {
      enemy.vx = (enemy.vx / speed) * maxSpeed;
      enemy.vy = (enemy.vy / speed) * maxSpeed;
    }
    enemy.angle = Math.atan2(enemy.vy, enemy.vx);
  }

  function updateEnemy(enemy, dt) {
    const p = state.player;
    const spec = ENEMIES[enemy.type];
    enemy.t += dt;
    enemy.shieldFlash = Math.max(0, enemy.shieldFlash - dt);
    enemy.flashWhite = Math.max(0, enemy.flashWhite - dt);
    enemy.spawnT = Math.max(0, enemy.spawnT - dt);

    if (state.demo) {
      if (dist2(enemy.x, enemy.y, enemy.wanderX, enemy.wanderY) < 60 * 60 || rng.chance(0.002)) {
        const target = demoTarget();
        enemy.wanderX = target.x;
        enemy.wanderY = target.y;
      }
      steer(enemy, enemy.wanderX, enemy.wanderY, dt, spec.accel * 0.5, spec.speed * 0.55);
    } else if (enemy.type === 'dart' || enemy.type === 'mini') {
      steer(enemy, p.x, p.y, dt, spec.accel, spec.speed);
    } else if (enemy.type === 'weaver') {
      const dx = p.x - enemy.x;
      const dy = p.y - enemy.y;
      const len = Math.hypot(dx, dy) || 1;
      const sway = Math.sin(enemy.t * 3.4) * 150;
      steer(enemy, p.x + (-dy / len) * sway, p.y + (dx / len) * sway, dt, spec.accel, spec.speed);
      enemy.fireT -= dt;
      if (enemy.fireT <= 0 && len < 560 && p.alive) {
        enemy.fireT = spec.fireEvery * rng.range(0.85, 1.2);
        spawnEnemyBullet(enemy.x, enemy.y, Math.atan2(dy, dx), spec.bulletSpeed);
      }
    } else if (enemy.type === 'splitter') {
      steer(enemy, p.x, p.y, dt, spec.accel, spec.speed);
    } else if (enemy.type === 'carrier') {
      const dx = p.x - enemy.x;
      const dy = p.y - enemy.y;
      const len = Math.hypot(dx, dy) || 1;
      const hold = len > 340 ? 1 : -0.4;
      steer(enemy, enemy.x + dx * hold, enemy.y + dy * hold, dt, spec.accel, spec.speed);
      enemy.launchT -= dt;
      if (enemy.launchT <= 0 && state.enemies.length < 26) {
        enemy.launchT = spec.launchEvery;
        const dart = spawnEnemy('dart', { x: enemy.x, y: enemy.y + 20 });
        dart.vx = rng.range(-60, 60);
        dart.vy = 140;
        burst(enemy.x, enemy.y + 20, '#fca5a5', 6, 110, 0.3, 2.2);
      }
    } else if (enemy.type === 'tank') {
      steer(enemy, p.x, p.y, dt, spec.accel, spec.speed);
      enemy.fireT -= dt;
      if (enemy.fireT <= 0 && p.alive) {
        enemy.fireT = spec.burstEvery;
        const base = enemy.t * 0.7;
        for (let i = 0; i < spec.burstCount; i++) {
          spawnEnemyBullet(enemy.x, enemy.y, base + (i / spec.burstCount) * TAU, spec.bulletSpeed);
        }
        burst(enemy.x, enemy.y, '#fca5a5', 8, 130, 0.25, 2.2);
      }
    } else if (enemy.type === 'boss') {
      const targetX = VIEW_W / 2 + Math.sin(enemy.t * 0.45) * 270;
      const targetY = 212 + Math.sin(enemy.t * 0.8) * 22;
      steer(enemy, targetX, targetY, dt, spec.accel, spec.speed);
      enemy.angle = Math.PI / 2; // the dreadnought always faces down at the player
      enemy.shieldT -= dt;
      if (enemy.shieldT <= 0) {
        enemy.shieldT = spec.shieldEvery;
        enemy.shield = (enemy.shield + 1) % 3;
        enemy.shieldFlash = 0.4;
        burst(enemy.x, enemy.y, PRISM[enemy.shield].main, 18, 220, 0.4, 3);
        floater(enemy.x, enemy.y - 84, `SHIELD ${PRISM[enemy.shield].name}`, PRISM[enemy.shield].bright, 22);
      }
      enemy.patternT -= dt;
      if (enemy.patternT <= 0 && p.alive) {
        enemy.pattern = (enemy.pattern + 1) % 3;
        if (enemy.pattern === 0) {
          enemy.patternT = 2.4;
          const base = rng.angle();
          for (let i = 0; i < 20; i++) spawnEnemyBullet(enemy.x, enemy.y, base + (i / 20) * TAU, 195);
        } else if (enemy.pattern === 1) {
          enemy.patternT = 2.0;
          const aim = Math.atan2(p.y - enemy.y, p.x - enemy.x);
          for (let i = -2; i <= 2; i++) spawnEnemyBullet(enemy.x, enemy.y + 30, aim + i * 0.16, 300);
        } else {
          enemy.patternT = 3.0;
          if (state.enemies.length < 22) {
            spawnEnemy('dart', { x: enemy.x - 70, y: enemy.y + 40 });
            spawnEnemy('dart', { x: enemy.x + 70, y: enemy.y + 40 });
          }
        }
      }
    }

    enemy.x += enemy.vx * dt;
    enemy.y += enemy.vy * dt;
    if (enemy.type !== 'boss') {
      enemy.x = clamp(enemy.x, -60, VIEW_W + 60);
      enemy.y = clamp(enemy.y, -80, VIEW_H + 60);
    }
  }

  function updateWaveDirector(dt) {
    if (state.demo || state.gameOver) return;
    if (state.wavePhase === 'banner') {
      state.phaseT -= dt;
      if (state.phaseT <= 0) state.wavePhase = 'active';
      return;
    }
    if (state.wavePhase === 'active') {
      state.spawnT -= dt;
      if (state.spawnQueue.length > 0 && state.spawnT <= 0 && state.enemies.length < 24) {
        const group = state.spawnQueue.shift();
        releaseGroup(group);
        state.spawnT = group.kind === 'stream' ? 0.55 : 1.15;
      }
      if (state.spawnQueue.length === 0 && state.enemies.length === 0) {
        state.wavePhase = 'clear';
        state.phaseT = 1.7;
        const bonus = waveClearBonus(state.wave);
        addScore(bonus, VIEW_W / 2, 300, false);
        banner('WAVE CLEAR', `BONUS +${bonus}`, 1.7);
        audio.waveSting();
      }
      return;
    }
    if (state.wavePhase === 'clear') {
      state.phaseT -= dt;
      if (state.phaseT <= 0) startWave(state.wave + 1);
    }
  }

  function updateCollisions(dt) {
    const p = state.player;
    for (const bullet of state.bullets) {
      bullet.x += bullet.vx * dt;
      bullet.y += bullet.vy * dt;
      bullet.life -= dt;
      if (rng.chance(0.5)) {
        state.particles.push({
          x: bullet.x, y: bullet.y, vx: -bullet.vx * 0.05, vy: -bullet.vy * 0.05,
          life: 0.16, maxLife: 0.16, size: 2, color: PRISM[bullet.color].main, drag: 3,
        });
      }
    }
    for (const bullet of state.bullets) {
      if (bullet.life <= 0) continue;
      for (const enemy of state.enemies) {
        if (enemy.dead || enemy.spawnT > 0.2) continue;
        const rr = enemy.radius + bullet.r;
        if (dist2(bullet.x, bullet.y, enemy.x, enemy.y) < rr * rr) {
          bullet.life = 0;
          damageEnemy(enemy, bullet.color);
          break;
        }
      }
    }
    state.bullets = state.bullets.filter((b) => b.life > 0 && b.x > -30 && b.x < VIEW_W + 30 && b.y > -30 && b.y < VIEW_H + 30);

    for (const b of state.ebullets) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
    }
    if (p.alive) {
      for (const b of state.ebullets) {
        if (b.life <= 0) continue;
        const rr = PLAYER.radius + b.r - 3;
        if (dist2(b.x, b.y, p.x, p.y) < rr * rr) {
          b.life = 0;
          hitPlayer();
        }
      }
    }
    state.ebullets = state.ebullets.filter((b) => b.life > 0 && b.x > -40 && b.x < VIEW_W + 40 && b.y > -40 && b.y < VIEW_H + 40);

    if (p.alive) {
      for (const enemy of state.enemies) {
        if (enemy.dead || enemy.spawnT > 0.2) continue;
        const rr = PLAYER.radius + enemy.radius * 0.82;
        if (dist2(enemy.x, enemy.y, p.x, p.y) < rr * rr) {
          if (p.dashT > 0) {
            damageEnemy(enemy, p.color);
            p.x += p.dashDx * 6;
            p.y += p.dashDy * 6;
          } else {
            const wasAlive = state.lives;
            if (hitPlayer() && state.lives < wasAlive) {
              enemy.dead = true;
              explode(enemy.x, enemy.y, PRISM[enemy.shield].main, false);
            }
          }
        }
      }
    }

    for (const pu of state.powerups) {
      pu.t += dt;
      pu.life -= dt;
      const d2 = dist2(pu.x, pu.y, p.x, p.y);
      if (p.alive && d2 < 110 * 110) {
        const len = Math.sqrt(d2) || 1;
        pu.vx += ((p.x - pu.x) / len) * 900 * dt;
        pu.vy += ((p.y - pu.y) / len) * 900 * dt;
      }
      pu.vx *= Math.exp(-1.6 * dt);
      pu.vy *= Math.exp(-1.6 * dt);
      pu.x += pu.vx * dt;
      pu.y += pu.vy * dt;
      if (p.alive && d2 < (PLAYER.radius + 17) ** 2) {
        pu.life = 0;
        applyPowerup(pu.kind);
      }
    }
    state.powerups = state.powerups.filter((pu) => pu.life > 0);
    state.enemies = state.enemies.filter((e) => !e.dead);
  }

  function applyPowerup(kind) {
    const p = state.player;
    state.stats.powerupsTaken += 1;
    if (kind === 'spread') p.spreadT = POWERUPS.spread.seconds;
    if (kind === 'rapid') p.rapidT = POWERUPS.rapid.seconds;
    if (kind === 'shield') p.shieldT = POWERUPS.shield.seconds;
    if (kind === 'bomb') state.bombs = Math.min(PLAYER.maxBombs, state.bombs + 1);
    if (kind === 'life') state.lives += 1;
    floater(p.x, p.y - 32, POWERUPS[kind].label, POWERUPS[kind].color, 24);
    burst(p.x, p.y, POWERUPS[kind].color, 14, 180, 0.4, 2.6);
    audio.powerup();
  }

  function updateEffects(dt) {
    for (const pt of state.particles) {
      pt.life -= dt;
      const damp = Math.exp(-pt.drag * dt);
      pt.vx *= damp;
      pt.vy *= damp;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
    }
    state.particles = state.particles.filter((pt) => pt.life > 0);
    for (const f of state.floaters) {
      f.life -= dt;
      f.y += f.vy * dt;
      f.vy *= Math.exp(-2.4 * dt);
    }
    state.floaters = state.floaters.filter((f) => f.life > 0);
    for (const s of state.shockwaves) {
      s.life -= dt;
      const k = 1 - Math.max(0, s.life) / s.maxLife;
      s.r = 6 + (s.maxR - 6) * (1 - (1 - k) * (1 - k));
    }
    state.shockwaves = state.shockwaves.filter((s) => s.life > 0);
    for (const a of state.afterimages) a.life -= dt;
    state.afterimages = state.afterimages.filter((a) => a.life > 0);
    state.shake = Math.max(0, state.shake - dt * 46);
    state.flash = Math.max(0, state.flash - dt * 1.8);
    state.bannerT = Math.max(0, state.bannerT - dt);
    state.core.x = VIEW_W / 2 + Math.sin(state.time * 0.13) * 54;
    state.core.y = 344 + Math.cos(state.time * 0.1) * 34;
    state.core.pulse = (state.core.pulse + dt * 0.5) % 1;
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) {
        state.comboChain = 0;
        state.comboMult = 1;
      }
    }
  }

  function update(dt, rawDt, input, actions) {
    state.slowmoT = Math.max(0, state.slowmoT - rawDt);
    if (state.hitstop > 0) {
      state.hitstop -= rawDt;
      updateEffects(dt * 0.25);
      return;
    }
    state.time += dt;
    if (state.demo) {
      for (const enemy of state.enemies) updateEnemy(enemy, dt);
      const p = state.player;
      p.angle += dt * 0.35;
      if (rng.chance(0.12)) {
        state.particles.push({
          x: rng.range(40, VIEW_W - 40), y: rng.range(100, VIEW_H - 40),
          vx: rng.range(-12, 12), vy: rng.range(-20, -6),
          life: rng.range(0.8, 1.8), maxLife: 1.8, size: rng.range(1.4, 2.8),
          color: PRISM[rng.int(0, 2)].main, drag: 0.4,
        });
      }
      updateEffects(dt);
      return;
    }
    updateWaveDirector(dt);
    updatePlayer(dt, input, actions);
    for (const enemy of state.enemies) updateEnemy(enemy, dt);
    updateCollisions(dt);
    updateEffects(dt);
  }

  /** Attract-mode wander targets stay in the arena's edge bands so the demo
   *  fleet frames the title logo instead of drifting across its text. */
  function demoTarget() {
    const band = rng.int(0, 3);
    if (band === 0) return { x: rng.range(80, 250), y: rng.range(130, VIEW_H - 110) };
    if (band === 1) return { x: rng.range(VIEW_W - 250, VIEW_W - 80), y: rng.range(130, VIEW_H - 110) };
    if (band === 2) return { x: rng.range(120, VIEW_W - 120), y: rng.range(VIEW_H - 110, VIEW_H - 50) };
    return { x: rng.chance(0.5) ? rng.range(90, 280) : rng.range(VIEW_W - 280, VIEW_W - 90), y: rng.range(105, 175) };
  }

  function startDemo() {
    reset();
    state.demo = true;
    state.wavePhase = 'active';
    state.spawnQueue = [];
    state.bannerT = 0;
    const scenic = [
      ['tank', 150, 230], ['dart', 175, 430], ['weaver', 140, 560],
      ['carrier', 1130, 230], ['splitter', 1110, 430], ['dart', 1145, 560],
      ['weaver', 300, 640], ['dart', 980, 640],
    ];
    scenic.forEach(([kind, x, y], i) => {
      const enemy = spawnEnemy(kind, { x, y, color: i % 3 });
      const target = demoTarget();
      enemy.wanderX = target.x;
      enemy.wanderY = target.y;
    });
    state.player.x = VIEW_W / 2;
    state.player.y = VIEW_H - 110;
    state.player.angle = -Math.PI / 2;
  }

  return {
    state,
    reset,
    startDemo,
    startWave,
    update,
    spawnEnemy,
    spawnEnemyBullet,
    spawnPowerup,
    damageEnemy,
    hitPlayer,
    useBomb,
    setColor,
    addScore,
    banner,
    burst,
    explode,
    floater,
    setCombo(chain) {
      state.comboChain = chain;
      state.comboMult = Math.min(COMBO.maxMult, 1 + Math.floor(chain / COMBO.killsPerStep));
      state.comboTimer = COMBO.window;
    },
  };
}
