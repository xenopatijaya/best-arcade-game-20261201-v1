// All canvas drawing: the parallax starfield and drifting star-core, every
// ship silhouette, shield rings, particles, the arcade HUD (score top-centre,
// lives top-left, wave top-right, combo, bombs, dash and boss bar), banners
// and the title / pause / game-over screens. Hand-written canvas 2D with
// additive glow; nothing here mutates the world.

import { COMBO, PLAYER, POWERUPS, PRISM, VIEW_H, VIEW_W } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const TAU = Math.PI * 2;
const FONT_BIG = '"Arial Black", "Segoe UI", Arial, sans-serif';
const FONT_UI = '"Segoe UI", Arial, sans-serif';

function makeBackdrop() {
  let s = 987654321;
  const rand = () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
  const stars = [];
  for (let layer = 0; layer < 3; layer++) {
    for (let i = 0; i < 90; i++) {
      stars.push({ x: rand() * VIEW_W, y: rand() * VIEW_H, layer, tw: rand() * TAU, size: 0.8 + rand() * (1 + layer) });
    }
  }
  const nebulae = [];
  const hues = ['rgba(88,28,135,', 'rgba(8,145,178,', 'rgba(190,24,93,', 'rgba(30,64,175,', 'rgba(124,58,237,'];
  for (let i = 0; i < 9; i++) {
    nebulae.push({ x: rand() * VIEW_W, y: rand() * VIEW_H, r: 140 + rand() * 260, color: hues[i % hues.length], drift: rand() * TAU });
  }
  return { stars, nebulae };
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW_W;
  canvas.height = VIEW_H;
  const backdrop = makeBackdrop();

  function glowText(text, x, y, size, color, align = 'center', font = FONT_BIG, glow = 16) {
    ctx.save();
    ctx.font = `${size}px ${font}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.shadowColor = color;
    ctx.shadowBlur = glow;
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    if (glow > 0) ctx.fillText(text, x, y);
    ctx.restore();
  }

  function plainText(text, x, y, size, color, align = 'center', weight = '700') {
    ctx.save();
    ctx.font = `${weight} ${size}px ${FONT_UI}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  function panel(x, y, w, h, radius = 12, alpha = 0.55) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.fillStyle = `rgba(6,10,26,${alpha})`;
    ctx.fill();
    ctx.strokeStyle = 'rgba(125,211,252,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  function drawBackground(state, showCore = true) {
    const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    grad.addColorStop(0, '#070a1e');
    grad.addColorStop(0.55, '#0a0f2e');
    grad.addColorStop(1, '#05060f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    const px = (state.player.x - VIEW_W / 2) * 0.012;
    const py = (state.player.y - VIEW_H / 2) * 0.012;
    for (const n of backdrop.nebulae) {
      const nx = n.x + Math.sin(state.time * 0.05 + n.drift) * 18 - px * 2;
      const ny = n.y + Math.cos(state.time * 0.04 + n.drift) * 12 - py * 2;
      const g = ctx.createRadialGradient(nx, ny, 0, nx, ny, n.r);
      g.addColorStop(0, `${n.color}0.20)`);
      g.addColorStop(0.6, `${n.color}0.08)`);
      g.addColorStop(1, `${n.color}0)`);
      ctx.fillStyle = g;
      ctx.fillRect(nx - n.r, ny - n.r, n.r * 2, n.r * 2);
    }

    for (const star of backdrop.stars) {
      const depth = [0.4, 0.8, 1.4][star.layer];
      const sx = star.x - px * depth * 6;
      const sy = (star.y + state.time * (2 + star.layer * 3)) % VIEW_H - py * depth * 6;
      const tw = 0.55 + 0.45 * Math.sin(state.time * 2.2 + star.tw);
      ctx.save();
      ctx.globalAlpha = tw * (0.35 + star.layer * 0.25);
      ctx.fillStyle = star.layer === 2 ? '#e0f2fe' : '#c7d2fe';
      ctx.beginPath();
      ctx.arc(sx, sy < 0 ? sy + VIEW_H : sy, star.size, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    // Arena frame with glowing corners.
    ctx.save();
    ctx.strokeStyle = 'rgba(56,189,248,0.28)';
    ctx.lineWidth = 2;
    ctx.strokeRect(14, 74, VIEW_W - 28, VIEW_H - 88);
    ctx.strokeStyle = 'rgba(125,211,252,0.8)';
    ctx.lineWidth = 3;
    const c = 26;
    const corners = [[14, 74, 1, 1], [VIEW_W - 14, 74, -1, 1], [14, VIEW_H - 14, 1, -1], [VIEW_W - 14, VIEW_H - 14, -1, -1]];
    for (const [x, y, sx, sy] of corners) {
      ctx.beginPath();
      ctx.moveTo(x + sx * c, y);
      ctx.lineTo(x, y);
      ctx.lineTo(x, y + sy * c);
      ctx.stroke();
    }
    ctx.restore();

    if (showCore) drawCore(state);
  }

  function drawCore(state) {
    const { x, y, pulse } = state.core;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(x, y, 0, x, y, 120);
    glow.addColorStop(0, 'rgba(254,249,195,0.35)');
    glow.addColorStop(0.35, 'rgba(251,191,36,0.14)');
    glow.addColorStop(1, 'rgba(251,191,36,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - 120, y - 120, 240, 240);
    ctx.restore();

    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = 'rgba(253,224,171,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      ctx.save();
      ctx.rotate(state.time * (0.25 + i * 0.14) * (i % 2 ? -1 : 1));
      ctx.setLineDash([16, 10]);
      ctx.beginPath();
      ctx.arc(0, 0, 30 + i * 12, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
    const ringR = 20 + pulse * 90;
    ctx.globalAlpha = (1 - pulse) * 0.35;
    ctx.strokeStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(0, 0, ringR, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 1;
    const orb = ctx.createRadialGradient(-5, -6, 2, 0, 0, 22);
    orb.addColorStop(0, '#fffbeb');
    orb.addColorStop(0.55, '#fbbf24');
    orb.addColorStop(1, '#b45309');
    ctx.fillStyle = orb;
    ctx.shadowColor = '#fbbf24';
    ctx.shadowBlur = 24;
    ctx.beginPath();
    ctx.arc(0, 0, 19 + Math.sin(state.time * 2.4) * 1.6, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawShieldRing(enemy, time) {
    const color = PRISM[enemy.shield];
    const flash = enemy.shieldFlash > 0;
    const r = enemy.radius + 8 + (flash ? 4 : 0) + Math.sin(time * 3 + enemy.t) * 1.2;
    ctx.save();
    ctx.translate(enemy.x, enemy.y);
    ctx.rotate(time * 1.6 + enemy.t);
    ctx.strokeStyle = color.main;
    ctx.lineWidth = (enemy.type === 'boss' ? 5 : 3.4) + (flash ? 1.8 : 0);
    ctx.shadowColor = color.main;
    ctx.shadowBlur = flash ? 24 : 12;
    ctx.setLineDash(enemy.type === 'boss' ? [26, 12] : [13, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.stroke();
    ctx.restore();
    if (enemy.flashWhite > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.75, enemy.flashWhite * 5);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(enemy.x, enemy.y, enemy.radius, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }

  function hullPath(points) {
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
    ctx.closePath();
  }

  function drawEnemy(enemy, time) {
    const color = PRISM[enemy.shield];
    const scaleIn = enemy.spawnT > 0 ? 1 - enemy.spawnT / 0.35 : 1;
    const scale = 0.4 + 0.6 * scaleIn;
    ctx.save();
    ctx.translate(enemy.x, enemy.y);
    ctx.scale(scale, scale);
    ctx.rotate(enemy.angle);
    ctx.shadowBlur = 10;
    ctx.shadowColor = 'rgba(0,0,0,0.6)';

    if (enemy.type === 'dart' || enemy.type === 'mini') {
      const s = enemy.type === 'mini' ? 0.68 : 1;
      ctx.scale(s, s);
      hullPath([[18, 0], [-8, 11], [-14, 5], [-10, 0], [-14, -5], [-8, -11]]);
      ctx.fillStyle = '#1e293b';
      ctx.fill();
      ctx.strokeStyle = color.main;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = color.main;
      hullPath([[10, 0], [-2, 4], [-2, -4]]);
      ctx.fill();
    } else if (enemy.type === 'weaver') {
      ctx.beginPath();
      ctx.arc(0, 0, 17, -2.2, 2.2);
      ctx.arc(-4, 0, 11, 2.4, -2.4, true);
      ctx.closePath();
      ctx.fillStyle = '#312e45';
      ctx.fill();
      ctx.strokeStyle = color.main;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(6, 0, 4.5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = color.main;
      ctx.beginPath();
      ctx.arc(6, 0, 2.4, 0, TAU);
      ctx.fill();
    } else if (enemy.type === 'splitter') {
      hullPath([[20, 0], [0, 17], [-20, 0], [0, -17]]);
      ctx.fillStyle = '#27324a';
      ctx.fill();
      ctx.strokeStyle = color.main;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      for (const [ox, oy] of [[6, 0], [-5, 6], [-5, -6]]) {
        ctx.fillStyle = color.bright;
        ctx.beginPath();
        ctx.arc(ox, oy, 3.6, 0, TAU);
        ctx.fill();
      }
    } else if (enemy.type === 'carrier') {
      hullPath([[26, 0], [14, 14], [-20, 18], [-27, 8], [-27, -8], [-20, -18], [14, -14]]);
      ctx.fillStyle = '#232c42';
      ctx.fill();
      ctx.strokeStyle = color.main;
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-16, -7, 26, 14);
      ctx.strokeStyle = 'rgba(248,250,252,0.5)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-16, -7, 26, 14);
      const blink = Math.sin(time * 5 + enemy.t) > 0;
      ctx.fillStyle = blink ? '#f87171' : '#7f1d1d';
      ctx.beginPath();
      ctx.arc(16, 9, 3, 0, TAU);
      ctx.arc(16, -9, 3, 0, TAU);
      ctx.fill();
      ctx.fillStyle = color.main;
      ctx.beginPath();
      ctx.arc(-3, 0, 5, 0, TAU);
      ctx.fill();
    } else if (enemy.type === 'tank') {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        const px = Math.cos(a) * 27;
        const py = Math.sin(a) * 27;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = '#2b3049';
      ctx.fill();
      ctx.strokeStyle = color.main;
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.fillStyle = '#171d30';
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#f87171';
      ctx.beginPath();
      ctx.arc(0, 0, 5.5, 0, TAU);
      ctx.fill();
      const hpK = enemy.hp / enemy.maxHp;
      ctx.fillStyle = 'rgba(15,23,42,0.85)';
      ctx.fillRect(-18, -38, 36, 5);
      ctx.fillStyle = color.main;
      ctx.fillRect(-18, -38, 36 * hpK, 5);
    } else if (enemy.type === 'boss') {
      hullPath([[74, 0], [40, 30], [-30, 44], [-66, 26], [-56, 0], [-66, -26], [-30, -44], [40, -30]]);
      ctx.fillStyle = '#252b47';
      ctx.fill();
      ctx.strokeStyle = color.main;
      ctx.lineWidth = 3;
      ctx.stroke();
      hullPath([[46, 0], [18, 18], [-26, 24], [-40, 0], [-26, -24], [18, -18]]);
      ctx.fillStyle = '#171e36';
      ctx.fill();
      ctx.strokeStyle = 'rgba(248,250,252,0.55)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      for (const sy of [-34, 34]) {
        ctx.fillStyle = '#1e2745';
        ctx.beginPath();
        ctx.arc(-6, sy, 13, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = color.main;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(2, sy - 3, 18, 6);
      }
      ctx.fillStyle = color.main;
      ctx.shadowColor = color.main;
      ctx.shadowBlur = 20;
      ctx.beginPath();
      ctx.arc(4, 0, 11 + Math.sin(time * 4) * 1.5, 0, TAU);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(4, 0, 4.5, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    drawShieldRing(enemy, time);
  }

  function drawShipShape(x, y, angle, colorIndex, scale, alpha, time, thrust) {
    const color = PRISM[colorIndex];
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    ctx.globalAlpha = alpha;
    if (thrust > 0.08) {
      const flame = 12 + thrust * 14 + Math.sin(time * 34) * 3;
      const fg = ctx.createLinearGradient(-12, 0, -12 - flame, 0);
      fg.addColorStop(0, '#fff7ed');
      fg.addColorStop(0.4, '#fb923c');
      fg.addColorStop(1, 'rgba(249,115,22,0)');
      ctx.fillStyle = fg;
      hullPath([[-11, 5], [-12 - flame, 0], [-11, -5]]);
      ctx.fill();
    }
    hullPath([[22, 0], [4, 7], [-6, 16], [-12, 10], [-9, 0], [-12, -10], [-6, -16], [4, -7]]);
    const hull = ctx.createLinearGradient(0, -16, 0, 16);
    hull.addColorStop(0, '#f8fafc');
    hull.addColorStop(0.5, '#cbd5e1');
    hull.addColorStop(1, '#64748b');
    ctx.fillStyle = hull;
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 8;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    hullPath([[14, 0], [2, 5], [-4, 0], [2, -5]]);
    ctx.fillStyle = color.main;
    ctx.shadowColor = color.main;
    ctx.shadowBlur = 12;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(6, 0, 3.2, 0, TAU);
    ctx.fill();
    ctx.fillStyle = color.bright;
    ctx.fillRect(18, -1.6, 7, 3.2);
    ctx.restore();
  }

  function drawPlayer(state) {
    const p = state.player;
    if (!p.alive) return;
    for (const a of state.afterimages) {
      drawShipShape(a.x, a.y, a.angle, a.color, 1, (a.life / a.maxLife) * 0.45, state.time, 0);
    }
    const blink = p.invuln > 0 && Math.sin(state.time * 26) > 0.25;
    drawShipShape(p.x, p.y, p.angle, p.color, 1, blink ? 0.35 : 1, state.time, p.thrust);
    if (p.muzzle > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const mx = p.x + Math.cos(p.angle) * 26;
      const my = p.y + Math.sin(p.angle) * 26;
      const g = ctx.createRadialGradient(mx, my, 0, mx, my, 16);
      g.addColorStop(0, PRISM[p.color].bright);
      g.addColorStop(1, PRISM[p.color].glow.replace('0.55', '0'));
      ctx.fillStyle = g;
      ctx.fillRect(mx - 16, my - 16, 32, 32);
      ctx.restore();
    }
    if (p.shieldT > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(96,165,250,0.9)';
      ctx.lineWidth = 2.4;
      ctx.shadowColor = '#60a5fa';
      ctx.shadowBlur = 14;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 27 + Math.sin(state.time * 4) * 1.5, state.time * 2, state.time * 2 + TAU);
      ctx.stroke();
      ctx.restore();
    }
    if (p.dashCd <= 0 && p.dashT <= 0) {
      ctx.save();
      ctx.globalAlpha = 0.5 + 0.3 * Math.sin(state.time * 5);
      ctx.strokeStyle = PRISM[p.color].main;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 21, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawBullets(state) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const b of state.bullets) {
      const color = PRISM[b.color];
      const a = Math.atan2(b.vy, b.vx);
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(a);
      ctx.shadowColor = color.main;
      ctx.shadowBlur = 13;
      ctx.fillStyle = color.bright;
      ctx.beginPath();
      ctx.roundRect(-9, -2.6, 18, 5.2, 2.6);
      ctx.fill();
      ctx.fillStyle = color.main;
      ctx.beginPath();
      ctx.roundRect(-12, -1.6, 12, 3.2, 1.6);
      ctx.fill();
      ctx.restore();
    }
    for (const b of state.ebullets) {
      ctx.save();
      ctx.shadowColor = '#f87171';
      ctx.shadowBlur = 12;
      const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r + 2);
      g.addColorStop(0, '#fff1f2');
      g.addColorStop(0.45, '#fb7185');
      g.addColorStop(1, '#be123c');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawPowerups(state) {
    for (const pu of state.powerups) {
      const spec = POWERUPS[pu.kind];
      const blink = pu.life < 2 && Math.sin(state.time * 16) > 0;
      if (blink) continue;
      ctx.save();
      ctx.translate(pu.x, pu.y + Math.sin(pu.t * 4) * 3);
      ctx.rotate(Math.sin(pu.t * 2.4) * 0.25);
      ctx.shadowColor = spec.color;
      ctx.shadowBlur = 16;
      hullPath([[0, -15], [12, 0], [0, 15], [-12, 0]]);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.strokeStyle = spec.color;
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.fillStyle = spec.color;
      const letter = pu.kind === 'spread' ? 'S' : pu.kind === 'rapid' ? 'R' : pu.kind === 'shield' ? 'O' : pu.kind === 'bomb' ? 'B' : '+';
      plainText(letter, 0, 1, 15, '#ffffff');
      ctx.restore();
      plainText(spec.label, pu.x, pu.y + 26, 11, spec.color);
    }
  }

  function drawEffects(state) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const pt of state.particles) {
      const k = pt.life / pt.maxLife;
      ctx.save();
      ctx.globalAlpha = Math.min(1, k * 1.4);
      ctx.fillStyle = pt.color;
      ctx.shadowColor = pt.color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * (0.4 + 0.6 * k), 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    for (const s of state.shockwaves) {
      const k = Math.max(0, s.life) / s.maxLife;
      ctx.save();
      ctx.globalAlpha = k * 0.85;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width * k + 1;
      ctx.shadowColor = s.color;
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    for (const f of state.floaters) {
      const k = Math.max(0, f.life) / f.maxLife;
      ctx.save();
      ctx.globalAlpha = Math.min(1, k * 2);
      glowText(f.text, f.x, f.y, f.size, f.color, 'center', FONT_BIG, 10);
      ctx.restore();
    }
  }

  function drawHud(state, best) {
    const p = state.player;
    // Top bar backing.
    const bar = ctx.createLinearGradient(0, 0, 0, 68);
    bar.addColorStop(0, 'rgba(4,7,20,0.88)');
    bar.addColorStop(1, 'rgba(4,7,20,0.35)');
    ctx.fillStyle = bar;
    ctx.fillRect(0, 0, VIEW_W, 68);
    ctx.fillStyle = 'rgba(125,211,252,0.35)';
    ctx.fillRect(0, 68, VIEW_W, 1.5);

    // Lives, top-left corner: ship icons.
    plainText('LIVES', 20, 17, 12, '#93c5fd', 'left');
    const shown = Math.min(state.lives, 6);
    for (let i = 0; i < shown; i++) {
      drawShipShape(32 + i * 30, 42, -Math.PI / 2, p.color, 0.62, 1, state.time, 0);
    }
    if (state.lives > 6) plainText(`+${state.lives - 6}`, 32 + shown * 30 + 4, 42, 16, '#ffffff', 'left');
    if (state.lives <= 0) plainText('—', 32, 42, 18, '#f87171', 'left');

    // Score, top-centre, with the combo multiplier beneath it.
    plainText('SCORE', VIEW_W / 2, 15, 12, '#93c5fd');
    glowText(state.score.toLocaleString('en-US'), VIEW_W / 2, 40, 34, '#ffffff', 'center', FONT_BIG, 14);
    if (state.comboMult > 1) {
      const comboColor = PRISM[p.color].main;
      glowText(`x${state.comboMult} COMBO`, VIEW_W / 2, 82, 19, comboColor, 'center', FONT_BIG, 12);
      const barW = 190;
      ctx.save();
      ctx.fillStyle = 'rgba(15,23,42,0.8)';
      ctx.fillRect(VIEW_W / 2 - barW / 2, 94, barW, 6);
      ctx.fillStyle = comboColor;
      ctx.shadowColor = comboColor;
      ctx.shadowBlur = 8;
      ctx.fillRect(VIEW_W / 2 - barW / 2, 94, barW * Math.max(0, state.comboTimer / COMBO.window), 6);
      ctx.restore();
    } else {
      plainText(`BEST ${best.toLocaleString('en-US')}`, VIEW_W / 2, 82, 12, '#64748b');
    }

    // Wave, top-right corner.
    plainText('WAVE', VIEW_W - 20, 17, 12, '#93c5fd', 'right');
    glowText(String(state.wave), VIEW_W - 20, 42, 34, '#fde68a', 'right', FONT_BIG, 12);
    plainText(`KILLS ${state.kills}`, VIEW_W - 20, 84, 12, '#94a3b8', 'right');

    // Boss health bar, below the combo bar so the two never collide.
    if (state.boss) {
      const boss = state.boss;
      const w = 620;
      const x = VIEW_W / 2 - w / 2;
      const y = 124;
      plainText('DREADNOUGHT', VIEW_W / 2, y, 13, '#fca5a5');
      plainText(`SHIELD ${PRISM[boss.shield].name}`, x + w, y, 11, PRISM[boss.shield].bright, 'right');
      ctx.save();
      ctx.fillStyle = 'rgba(15,23,42,0.85)';
      ctx.fillRect(x, y + 10, w, 13);
      const k = Math.max(0, boss.hp / boss.maxHp);
      ctx.fillStyle = PRISM[boss.shield].main;
      ctx.shadowColor = PRISM[boss.shield].main;
      ctx.shadowBlur = 10;
      ctx.fillRect(x, y + 10, w * k, 13);
      ctx.strokeStyle = 'rgba(248,250,252,0.6)';
      ctx.strokeRect(x, y + 10, w, 13);
      ctx.restore();
    }

    // Bottom-left: bombs and dash readiness.
    panel(16, VIEW_H - 64, 210, 48, 10, 0.5);
    plainText('BOMBS', 28, VIEW_H - 50, 11, '#fde68a', 'left');
    for (let i = 0; i < state.bombs; i++) {
      const bx = 34 + i * 24;
      const by = VIEW_H - 30;
      ctx.save();
      ctx.fillStyle = '#1f2937';
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1.8;
      ctx.shadowColor = '#facc15';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(bx, by, 8, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(bx + 4, by - 7);
      ctx.quadraticCurveTo(bx + 9, by - 13, bx + 12, by - 11);
      ctx.stroke();
      ctx.restore();
    }
    plainText('[B]', 28 + Math.max(state.bombs, 1) * 24 + 8, VIEW_H - 30, 12, '#94a3b8', 'left');
    plainText('DASH', 140, VIEW_H - 50, 11, '#93c5fd', 'left');
    const dashK = p.dashCd <= 0 ? 1 : 1 - p.dashCd / PLAYER.dashCooldown;
    ctx.save();
    ctx.fillStyle = 'rgba(15,23,42,0.85)';
    ctx.fillRect(140, VIEW_H - 38, 68, 8);
    ctx.fillStyle = dashK >= 1 ? '#34d399' : '#38bdf8';
    ctx.fillRect(140, VIEW_H - 38, 68 * dashK, 8);
    ctx.restore();
    plainText(dashK >= 1 ? 'READY' : '', 140, VIEW_H - 22, 10, '#34d399', 'left');

    // Bottom-centre: the prism selector — the game's one rule, always visible.
    panel(VIEW_W / 2 - 175, VIEW_H - 64, 350, 48, 10, 0.5);
    plainText('PRISM', VIEW_W / 2 - 158, VIEW_H - 40, 12, '#e2e8f0', 'left');
    PRISM.forEach((color, i) => {
      const cx = VIEW_W / 2 - 58 + i * 58;
      const cy = VIEW_H - 40;
      const active = p.color === i;
      ctx.save();
      ctx.translate(cx, cy);
      if (active) ctx.scale(1.35, 1.35);
      ctx.shadowColor = color.main;
      ctx.shadowBlur = active ? 18 : 6;
      hullPath([[0, -11], [9, 0], [0, 11], [-9, 0]]);
      ctx.fillStyle = active ? color.main : '#1e293b';
      ctx.fill();
      ctx.strokeStyle = color.main;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
      plainText(String(i + 1), cx, VIEW_H - 20, 10, active ? '#ffffff' : '#64748b');
    });
    plainText(PRISM[p.color].name, VIEW_W / 2 + 158, VIEW_H - 40, 14, PRISM[p.color].main, 'right');

    // Bottom-right: active power-up timers.
    const timers = [
      ['SPREAD', p.spreadT, POWERUPS.spread],
      ['RAPID', p.rapidT, POWERUPS.rapid],
      ['SHIELD', p.shieldT, POWERUPS.shield],
    ].filter(([, t]) => t > 0);
    if (timers.length > 0) {
      panel(VIEW_W - 226, VIEW_H - 64, 210, 48, 10, 0.5);
      timers.forEach(([label, t, spec], i) => {
        const y = VIEW_H - 52 + i * 15;
        plainText(label, VIEW_W - 214, y, 10, spec.color, 'left');
        ctx.save();
        ctx.fillStyle = 'rgba(15,23,42,0.85)';
        ctx.fillRect(VIEW_W - 158, y - 4, 120, 7);
        ctx.fillStyle = spec.color;
        ctx.fillRect(VIEW_W - 158, y - 4, 120 * Math.min(1, t / spec.seconds), 7);
        ctx.restore();
      });
    }
  }

  function drawBanner(state) {
    if (state.bannerT <= 0) return;
    const k = Math.min(1, state.bannerT / 0.35);
    const scale = 0.85 + 0.15 * k;
    ctx.save();
    ctx.translate(VIEW_W / 2, 250);
    ctx.scale(scale, scale);
    ctx.globalAlpha = Math.min(1, state.bannerT * 2.2);
    const isWarning = state.bannerText === 'WARNING';
    glowText(state.bannerText, 0, 0, isWarning ? 58 : 52, isWarning ? '#f87171' : '#ffffff', 'center', FONT_BIG, 22);
    if (state.bannerSub) plainText(state.bannerSub, 0, 44, 17, '#bae6fd');
    ctx.restore();
  }

  function drawTitle(state, best) {
    ctx.save();
    const dim = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    dim.addColorStop(0, 'rgba(3,5,16,0.55)');
    dim.addColorStop(0.5, 'rgba(3,5,16,0.25)');
    dim.addColorStop(1, 'rgba(3,5,16,0.7)');
    ctx.fillStyle = dim;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.restore();

    // Logo: PRISM in the three prism colours over DEFENDER in white.
    const word = 'PRISM';
    ctx.save();
    ctx.font = `92px ${FONT_BIG}`;
    ctx.textBaseline = 'middle';
    const widths = [...word].map((ch) => ctx.measureText(ch).width);
    const total = widths.reduce((a, b) => a + b, 0) + 18;
    let lx = VIEW_W / 2 - total / 2;
    [...word].forEach((ch, i) => {
      const color = PRISM[i % 3];
      ctx.save();
      ctx.shadowColor = color.main;
      ctx.shadowBlur = 26;
      ctx.fillStyle = color.main;
      ctx.textAlign = 'left';
      ctx.fillText(ch, lx, 112);
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillText(ch, lx, 112);
      ctx.restore();
      lx += widths[i] + 5;
    });
    ctx.restore();
    glowText('DEFENDER', VIEW_W / 2, 190, 74, '#f8fafc', 'center', FONT_BIG, 20);
    plainText('COLOUR IS THE WEAPON — MATCH YOUR PRISM TO THEIR SHIELD', VIEW_W / 2, 236, 16, '#bae6fd');

    // The one rule, shown as three shield chips.
    PRISM.forEach((color, i) => {
      const cx = VIEW_W / 2 - 170 + i * 170;
      const cy = 280;
      ctx.save();
      ctx.strokeStyle = color.main;
      ctx.lineWidth = 3.4;
      ctx.shadowColor = color.main;
      ctx.shadowBlur = 12;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.arc(cx, cy, 21, state.time * 1.6, state.time * 1.6 + TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = color.main;
      hullPath([[cx, cy - 9], [cx + 7, cy], [cx, cy + 9], [cx - 7, cy]]);
      ctx.fill();
      ctx.restore();
      plainText(color.name, cx, cy + 38, 13, color.bright);
      plainText(`KEY ${i + 1}`, cx, cy + 55, 10, '#94a3b8');
    });

    panel(VIEW_W / 2 - 330, 350, 660, 142, 14, 0.74);
    plainText('HOW TO PLAY', VIEW_W / 2, 372, 15, '#fde68a');
    const lines = [
      ['WASD / ARROWS', 'MOVE', 'MOUSE', 'AIM'],
      ['HOLD CLICK / SPACE', 'FIRE', '1 2 3 · Q E · WHEEL', 'SWITCH PRISM'],
      ['SHIFT', 'DASH (INVINCIBLE)', 'B', 'BOMB'],
      ['P', 'PAUSE', 'M', 'MUTE'],
    ];
    lines.forEach(([k1, v1, k2, v2], i) => {
      const y = 400 + i * 23;
      plainText(k1, VIEW_W / 2 - 310, y, 13, '#7dd3fc', 'left');
      plainText(v1, VIEW_W / 2 - 120, y, 13, '#e2e8f0', 'left');
      plainText(k2, VIEW_W / 2 + 30, y, 13, '#7dd3fc', 'left');
      plainText(v2, VIEW_W / 2 + 220, y, 13, '#e2e8f0', 'left');
    });

    const pulse = 0.8 + 0.2 * Math.sin(state.time * 4.2);
    ctx.save();
    ctx.globalAlpha = pulse;
    glowText('PRESS ENTER OR CLICK TO START', VIEW_W / 2, 530, 26, '#ffffff', 'center', FONT_BIG, 16);
    ctx.restore();
    plainText(`BEST SCORE  ${best.toLocaleString('en-US')}`, VIEW_W / 2, 564, 15, '#fde68a');
    plainText('CHAIN MATCHING KILLS FOR x8 · EXTRA LIFE EVERY 25,000 · DREADNOUGHT EVERY 5 WAVES', VIEW_W / 2, 594, 12, '#94a3b8');
  }

  function drawGameOver(state, best, isNewBest) {
    ctx.save();
    ctx.fillStyle = 'rgba(8,2,8,0.68)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.restore();
    panel(VIEW_W / 2 - 410, 142, 820, 478, 18, 0.58);
    glowText('GAME OVER', VIEW_W / 2, 206, 78, '#f87171', 'center', FONT_BIG, 26);
    plainText('FINAL SCORE', VIEW_W / 2, 268, 16, '#93c5fd');
    glowText(state.score.toLocaleString('en-US'), VIEW_W / 2, 318, 64, '#ffffff', 'center', FONT_BIG, 20);
    if (isNewBest) glowText('NEW BEST!', VIEW_W / 2, 364, 24, '#fde68a', 'center', FONT_BIG, 14);

    panel(VIEW_W / 2 - 300, 392, 600, 104, 14, 0.62);
    const stats = [
      ['WAVE REACHED', String(state.wave)],
      ['KILLS', String(state.kills)],
      ['BEST SCORE', best.toLocaleString('en-US')],
    ];
    stats.forEach(([label, value], i) => {
      const x = VIEW_W / 2 - 190 + i * 190;
      plainText(label, x, 424, 12, '#93c5fd');
      glowText(value, x, 456, 30, '#ffffff', 'center', FONT_BIG, 10);
    });

    const pulse = 0.8 + 0.2 * Math.sin(state.time * 4.2);
    ctx.save();
    ctx.globalAlpha = pulse;
    glowText('PRESS ENTER TO RETRY', VIEW_W / 2, 548, 26, '#ffffff', 'center', FONT_BIG, 14);
    ctx.restore();
    plainText('TIP: DASH THROUGH BULLETS — YOU ARE INVINCIBLE MID-DASH', VIEW_W / 2, 588, 13, '#94a3b8');
  }

  function drawPaused(state) {
    ctx.save();
    ctx.fillStyle = 'rgba(3,5,16,0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.restore();
    glowText('PAUSED', VIEW_W / 2, 270, 56, '#ffffff', 'center', FONT_BIG, 18);
    plainText('P TO RESUME · ENTER TO RESTART', VIEW_W / 2, 330, 16, '#bae6fd');
    panel(VIEW_W / 2 - 280, 368, 560, 120, 14, 0.6);
    plainText('MATCH YOUR PRISM COLOUR TO THE ENEMY SHIELD RING', VIEW_W / 2, 398, 14, '#e2e8f0');
    plainText('WRONG COLOUR SPARKS OFF · CHAIN KILLS FOR x8 COMBO', VIEW_W / 2, 424, 14, '#e2e8f0');
    plainText('SHIFT DASH · B BOMB · 1/2/3 PRISM · M MUTE', VIEW_W / 2, 450, 14, '#7dd3fc');
  }

  function draw(state, screen, best, isNewBest = false) {
    ctx.save();
    if (state.shake > 0.2) {
      const sx = Math.sin(state.time * 131.7) * state.shake;
      const sy = Math.cos(state.time * 149.3) * state.shake * 0.7;
      ctx.translate(sx, sy);
    }
    drawBackground(state, screen !== SCREEN_TITLE);
    drawPowerups(state);
    for (const enemy of state.enemies) drawEnemy(enemy, state.time);
    drawBullets(state);
    if (screen !== SCREEN_TITLE) drawPlayer(state);
    drawEffects(state);
    ctx.restore();

    if (screen === SCREEN_TITLE) {
      drawTitle(state, best);
    } else {
      drawHud(state, best);
      drawBanner(state);
      if (screen === SCREEN_PAUSED) drawPaused(state);
      if (screen === SCREEN_OVER) drawGameOver(state, best, isNewBest);
    }

    if (state.flash > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.5, state.flash);
      ctx.fillStyle = '#fff7ed';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.restore();
    }

    // Vignette.
    const v = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.42, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.95);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }

  return { draw };
}
