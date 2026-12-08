// render-pitch.js — the stadium: floodlit stands, a waving crowd, club
// banners, advertising boards, striped grass, markings and both goals.

import { PITCH, TEAMS } from './teams.js';
import { clamp } from './physics.js';

// Deterministic crowd dots, generated once so the stands never shimmer.
const crowdDots = [];
{
  let seed = 1234567;
  const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (let i = 0; i < 2600; i++) {
    const top = rand() < 0.62;
    crowdDots.push({
      x: 8 + rand() * 1264,
      y: top ? 6 + rand() * 52 : 664 + rand() * 48,
      r: 2.1 + rand() * 2.2,
      side: rand() < 0.5 ? 0 : 1,
      tone: rand(),
      phase: rand() * Math.PI * 2,
    });
  }
}

export function drawStadium(ctx, state) {
  // Night sky and stand shells.
  const sky = ctx.createLinearGradient(0, 0, 0, 720);
  sky.addColorStop(0, '#0a1c2c');
  sky.addColorStop(0.5, '#0d2a3a');
  sky.addColorStop(1, '#081824');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1280, 720);
  ctx.fillStyle = '#122c3e';
  ctx.fillRect(0, 0, 1280, 66);
  ctx.fillRect(0, 656, 1280, 64);
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let i = 0; i < 5; i++) ctx.fillRect(0, 8 + i * 12, 1280, 2);
  for (let i = 0; i < 4; i++) ctx.fillRect(0, 664 + i * 13, 1280, 2);

  // The crowd, bouncing harder when a goal goes in.
  const excitement = state.phase === 'goal' ? 3.2 : 1;
  for (const dot of crowdDots) {
    const palette = TEAMS[dot.side].crowd;
    ctx.fillStyle = palette[Math.floor(dot.tone * palette.length)];
    const bob = Math.sin(state.time * 3.4 * excitement + dot.phase) * (state.phase === 'goal' ? 2.6 : 0.9);
    ctx.beginPath();
    ctx.arc(dot.x, dot.y + bob, dot.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Club banners across the far stand; during a match the scoreboard
  // covers the ends, so one derby banner sits in the clear middle.
  if (state.screen === 'menu') {
    drawBanner(ctx, 120, 16, TEAMS[0].banner, TEAMS[0]);
    drawBanner(ctx, 920, 16, TEAMS[1].banner, TEAMS[1]);
  } else {
    drawBanner(ctx, 632, 16, 'FLOODLIGHT DERBY', TEAMS[0], 356);
  }

  // Floodlight glow from the four corners.
  for (const [fx, fy] of [[40, 30], [1240, 30], [40, 690], [1240, 690]]) {
    const glow = ctx.createRadialGradient(fx, fy, 4, fx, fy, 330);
    glow.addColorStop(0, 'rgba(255,246,200,0.30)');
    glow.addColorStop(1, 'rgba(255,246,200,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(fx - 330, fy - 330, 660, 660);
    ctx.fillStyle = '#fff6c8';
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
      ctx.beginPath();
      ctx.arc(fx - 9 + i * 9, fy - 5 + j * 10, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawBanner(ctx, x, y, label, team, w = 240) {
  ctx.fillStyle = team.kit.shirtDark;
  roundRect(ctx, x, y, w, 34, 5);
  ctx.fill();
  ctx.strokeStyle = team.kit.trim;
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, 34, 5);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 21px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + 18);
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

const BOARDS = [
  ['KILN & CO. TEA', '#7a2b30'], ['FROSTMERE FERRY', '#1d5a8f'],
  ['LANTERN OIL', '#8a6a1e'], ['RIDGE RAILWAY', '#20503c'],
  ['EMBERWICK BAKERY', '#6e4630'], ['LAKE ICE Co.', '#2e6e8f'],
];

function drawBoards(ctx) {
  const w = 1280 / BOARDS.length;
  BOARDS.forEach(([text, colour], i) => {
    ctx.fillStyle = colour;
    ctx.fillRect(i * w + 2, 68, w - 4, 30);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = 'bold 15px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, i * w + w / 2, 84);
  });
}

export function drawPitch(ctx, state) {
  drawBoards(ctx);
  // Apron and striped grass.
  ctx.fillStyle = '#1e6b34';
  ctx.fillRect(34, 98, 1212, 564);
  const stripes = 14;
  const sw = PITCH.width / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 ? '#2c8a44' : '#27803d';
    ctx.fillRect(PITCH.left + i * sw, PITCH.top, sw + 1, PITCH.height);
  }
  // Worn patches near the goals and centre.
  ctx.fillStyle = 'rgba(190,170,90,0.10)';
  for (const [x, y, r] of [[PITCH.left + 60, PITCH.cy, 90], [PITCH.right - 60, PITCH.cy, 90], [PITCH.cx, PITCH.cy, 110]]) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  // Floodlight sheen down the middle.
  const sheen = ctx.createRadialGradient(PITCH.cx, PITCH.cy, 60, PITCH.cx, PITCH.cy, 640);
  sheen.addColorStop(0, 'rgba(255,255,220,0.10)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.13)');
  ctx.fillStyle = sheen;
  ctx.fillRect(PITCH.left, PITCH.top, PITCH.width, PITCH.height);

  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.left, PITCH.top, PITCH.width, PITCH.height);
  line(ctx, PITCH.cx, PITCH.top, PITCH.cx, PITCH.bottom);
  ctx.beginPath(); ctx.arc(PITCH.cx, PITCH.cy, 78, 0, Math.PI * 2); ctx.stroke();
  spot(ctx, PITCH.cx, PITCH.cy);
  for (const side of [-1, 1]) {
    const gx = side < 0 ? PITCH.left : PITCH.right;
    const inward = -side;
    ctx.strokeRect(
      Math.min(gx, gx + inward * PITCH.boxW), PITCH.cy - PITCH.boxH / 2,
      PITCH.boxW, PITCH.boxH);
    ctx.strokeRect(
      Math.min(gx, gx + inward * PITCH.sixW), PITCH.cy - PITCH.sixH / 2,
      PITCH.sixW, PITCH.sixH);
    spot(ctx, gx + inward * PITCH.spot, PITCH.cy);
    // Penalty arc.
    ctx.beginPath();
    ctx.arc(gx + inward * PITCH.spot, PITCH.cy, 62,
      side < 0 ? -0.95 : Math.PI - 0.95, side < 0 ? 0.95 : Math.PI + 0.95);
    ctx.stroke();
    drawGoal(ctx, gx, side);
  }
  // Corner arcs and flags.
  for (const [x, y, a] of [
    [PITCH.left, PITCH.top, 0], [PITCH.right, PITCH.top, Math.PI / 2],
    [PITCH.right, PITCH.bottom, Math.PI], [PITCH.left, PITCH.bottom, -Math.PI / 2],
  ]) {
    ctx.beginPath(); ctx.arc(x, y, 16, a, a + Math.PI / 2); ctx.stroke();
    ctx.strokeStyle = '#f5c542'; ctx.lineWidth = 2.5;
    line(ctx, x, y, x, y - 20);
    ctx.fillStyle = '#c1272d';
    ctx.beginPath();
    ctx.moveTo(x, y - 20); ctx.lineTo(x + 13, y - 15); ctx.lineTo(x, y - 10);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = 3;
  }
}

function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
}
function spot(ctx, x, y) {
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
}

function drawGoal(ctx, gx, side) {
  const depth = 30;
  const x0 = side < 0 ? gx - depth : gx;
  const y0 = PITCH.cy - PITCH.goalHalf;
  const h = PITCH.goalHalf * 2;
  // Net box with a simple mesh.
  ctx.fillStyle = 'rgba(240,248,255,0.20)';
  ctx.fillRect(x0, y0, depth, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) line(ctx, x0 + (depth / 4) * i, y0, x0 + (depth / 4) * i, y0 + h);
  for (let i = 1; i < 8; i++) line(ctx, x0, y0 + (h / 8) * i, x0 + depth, y0 + (h / 8) * i);
  // Posts and bar, drawn thick so both goals read at a glance.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.strokeRect(x0, y0, depth, h);
  ctx.fillStyle = '#ffffff';
  for (const py of [y0, y0 + h]) {
    ctx.beginPath(); ctx.arc(gx, py, 6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(x0, y0 + h, depth, 5);
}

export function drawConfetti(ctx, state) {
  for (const c of state.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.globalAlpha = clamp(c.life / 1.2, 0, 1);
    ctx.fillStyle = c.colour;
    ctx.fillRect(-c.size / 2, -c.size / 4, c.size, c.size / 2);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}
