// PRISM DEFENDER tuning tables: the three prism colours, every enemy's stats,
// the wave director's composition rules, scoring and power-up timing. All of the
// game's balance lives here so world.js reads as behaviour, not magic numbers.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const STEP = 1 / 60;
export const BEST_KEY = 'prism-defender-best-v1';

/** The three prism colours. Index is the cannon's colour and the shield's colour. */
export const PRISM = [
  { name: 'CYAN', main: '#22d3ee', bright: '#a5f3fc', deep: '#0e7490', glow: 'rgba(34,211,238,0.55)' },
  { name: 'MAGENTA', main: '#f0abfc', bright: '#fae8ff', deep: '#a21caf', glow: 'rgba(232,121,249,0.55)' },
  { name: 'AMBER', main: '#fbbf24', bright: '#fef3c7', deep: '#b45309', glow: 'rgba(251,191,36,0.55)' },
];

export const PLAYER = {
  radius: 15,
  accel: 2600,
  maxSpeed: 335,
  friction: 6.5,
  fireRate: 7.5, // shots per second
  rapidFireRate: 16,
  bulletSpeed: 760,
  bulletLife: 1.1,
  dashSpeed: 920,
  dashTime: 0.18,
  dashCooldown: 1.15,
  respawnInvuln: 2.2,
  startLives: 3,
  startBombs: 2,
  maxBombs: 5,
  extraLifeEvery: 25000,
};

export const COMBO = {
  maxMult: 8,
  window: 4.0, // seconds a chain survives without a matching kill
  killsPerStep: 2, // matching kills needed to raise the multiplier by one
};

export const ENEMIES = {
  dart:    { hp: 1, radius: 15, speed: 215, score: 100, accel: 520 },
  mini:    { hp: 1, radius: 10, speed: 275, score: 50, accel: 700 },
  weaver:  { hp: 2, radius: 17, speed: 165, score: 150, accel: 420, fireEvery: 2.3, bulletSpeed: 265 },
  splitter:{ hp: 2, radius: 19, speed: 120, score: 200, accel: 340 },
  carrier: { hp: 4, radius: 26, speed: 72, score: 300, accel: 200, launchEvery: 3.4 },
  tank:    { hp: 6, radius: 27, speed: 58, score: 400, accel: 160, burstEvery: 3.1, burstCount: 12, bulletSpeed: 205 },
  boss:    { hp: 64, radius: 64, speed: 95, score: 5000, accel: 120, shieldEvery: 4.2 },
};

export const POWERUPS = {
  spread: { label: 'SPREAD', color: '#34d399', seconds: 11 },
  rapid:  { label: 'RAPID', color: '#f472b6', seconds: 11 },
  shield: { label: 'SHIELD', color: '#60a5fa', seconds: 14 },
  bomb:   { label: 'BOMB +1', color: '#facc15', seconds: 0 },
  life:   { label: '1UP', color: '#f87171', seconds: 0 },
};
export const POWERUP_DROP_CHANCE = 0.17;
export const POWERUP_WEIGHTS = [
  ['spread', 30],
  ['rapid', 30],
  ['shield', 22],
  ['bomb', 12],
  ['life', 6],
];

/**
 * What a wave throws at the player. Returns a flat list of spawn orders; the
 * director in world.js releases them in formation groups over time.
 * Every fifth wave is a dreadnought with a light escort.
 */
export function waveComposition(wave) {
  const orders = [];
  if (wave % 5 === 0) {
    orders.push({ type: 'boss', formation: 'solo' });
    const escorts = Math.min(4 + wave / 5, 10);
    for (let i = 0; i < escorts; i++) orders.push({ type: 'dart', formation: 'stream' });
    return orders;
  }
  const budget = 5 + wave * 2;
  let spent = 0;
  const pick = (type, cost, formation) => {
    if (spent + cost <= budget + 2) {
      orders.push({ type, formation });
      spent += cost;
    }
  };
  // Formations first so early waves still read as set pieces.
  if (wave >= 2) for (let i = 0; i < 5; i++) pick('dart', 1, 'vee');
  if (wave >= 3) for (let i = 0; i < 8; i++) pick('dart', 1, 'ring');
  if (wave >= 4) for (let i = 0; i < 4; i++) pick('weaver', 2, 'stream');
  while (spent < budget) {
    const roll = (spent * 7 + wave * 13) % 10;
    if (wave >= 6 && roll === 9) pick('tank', 4, 'solo');
    else if (wave >= 5 && roll === 8) pick('carrier', 3, 'solo');
    else if (wave >= 3 && roll >= 6) pick('splitter', 2, 'stream');
    else if (wave >= 2 && roll >= 4) pick('weaver', 2, 'stream');
    else pick('dart', 1, 'stream');
    if (orders.length > 60) break;
  }
  return orders;
}

export function waveClearBonus(wave) {
  return 250 + wave * 150;
}

export function bossHpForWave(wave) {
  return ENEMIES.boss.hp + Math.max(0, wave - 5) * 8;
}
