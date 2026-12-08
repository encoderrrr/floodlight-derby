// render-players.js — kit-clad players with numbers, running legs, slides,
// keeper dives and celebrations, plus the ball with its height shadow.

import { TEAMS } from './teams.js';
import { clamp } from './physics.js';

export function drawBall(ctx, ball) {
  // Shadow stays on the grass while the ball rises.
  const lift = clamp(ball.z, 0, 90);
  ctx.fillStyle = `rgba(0,0,0,${0.34 - lift * 0.002})`;
  ctx.beginPath();
  ctx.ellipse(ball.x + lift * 0.35, ball.y + 7, 9 - lift * 0.03, 4.2, 0, 0, Math.PI * 2);
  ctx.fill();
  const r = 8.5 + lift * 0.045;
  const by = ball.y - lift * 0.85;
  const grad = ctx.createRadialGradient(ball.x - 3, by - 3, 1, ball.x, by, r);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.75, '#eef1f4');
  grad.addColorStop(1, '#b9c2cc');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(ball.x, by, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(20,30,40,0.55)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // Pentagons that wheel as the ball rolls.
  ctx.fillStyle = '#18222c';
  for (let i = 0; i < 5; i++) {
    const a = ball.spin + (i / 5) * Math.PI * 2;
    const px = ball.x + Math.cos(a) * r * 0.58;
    const py = by + Math.sin(a) * r * 0.58;
    ctx.beginPath(); ctx.arc(px, py, r * 0.24, 0, Math.PI * 2); ctx.fill();
  }
  ctx.beginPath(); ctx.arc(ball.x, by, r * 0.3, 0, Math.PI * 2); ctx.fill();
}

export function drawShirt(ctx, x, y, kit, number, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = kit.shirt;
  ctx.beginPath();
  ctx.moveTo(-13, -16); ctx.lineTo(-22, -4); ctx.lineTo(-14, 2); ctx.lineTo(-13, 18);
  ctx.lineTo(13, 18); ctx.lineTo(14, 2); ctx.lineTo(22, -4); ctx.lineTo(13, -16);
  ctx.quadraticCurveTo(0, -9, -13, -16);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = kit.trim;
  ctx.fillRect(-13, 4, 26, 4);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(number, 0, -4);
  ctx.restore();
}

function drawPlayer(ctx, state, p) {
  const team = TEAMS[p.team];
  const kit = p.role === 'GK' ? team.gkKit : team.kit;
  const speed = Math.hypot(p.vx, p.vy);
  const runPhase = state.time * (6 + speed * 0.055) + p.index * 1.7;
  const bob = speed > 20 ? Math.abs(Math.sin(runPhase)) * 2.4 : Math.sin(state.time * 2 + p.index) * 0.7;
  const celebrating = p.celebrate > 0;
  const jump = celebrating ? Math.abs(Math.sin(state.time * 7 + p.index)) * 9 : 0;

  // Ground shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(p.x + 3, p.y + 15, 14, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Controlled-player ring and direction chevron.
  if (p === state.controlled && state.phase === 'play' && state.screen === 'match') {
    ctx.strokeStyle = '#ffd94d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 13, 19, 8, 0, 0, Math.PI * 2);
    ctx.stroke();
    const cx = p.x + Math.cos(p.face) * 30;
    const cy = p.y - 6 + Math.sin(p.face) * 30;
    ctx.fillStyle = '#ffd94d';
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(p.face);
    ctx.beginPath();
    ctx.moveTo(8, 0); ctx.lineTo(-5, -6); ctx.lineTo(-5, 6);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  // Ball-carrier marker.
  if (state.ball.owner === p && state.screen === 'match') {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - 34 - Math.sin(state.time * 6) * 2);
    ctx.lineTo(p.x - 6, p.y - 44 - Math.sin(state.time * 6) * 2);
    ctx.lineTo(p.x + 6, p.y - 44 - Math.sin(state.time * 6) * 2);
    ctx.closePath(); ctx.fill();
  }

  ctx.save();
  ctx.translate(p.x, p.y - bob - jump);
  if (p.slide > 0) ctx.rotate(p.face + Math.PI / 2.4);
  if (p.dive > 0) ctx.rotate(p.diveDir * 1.15);

  const lean = clamp(speed / 900, 0, 0.22);
  ctx.rotate(Math.cos(p.face) * lean * 0.4);

  // Legs with socks and boots, scissoring as he runs.
  const stride = speed > 20 ? Math.sin(runPhase) * 9 : 3;
  for (const side of [-1, 1]) {
    const footX = side * 6 + Math.cos(p.face) * stride * side;
    const footY = 15 + Math.sin(p.face) * stride * side * 0.5;
    ctx.strokeStyle = kit.socks;
    ctx.lineWidth = 5.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(side * 5, 6);
    ctx.lineTo(footX, footY);
    ctx.stroke();
    ctx.fillStyle = '#141a20';
    ctx.beginPath(); ctx.arc(footX, footY + 1, 3.6, 0, Math.PI * 2); ctx.fill();
  }
  // Shorts.
  ctx.fillStyle = kit.shorts;
  ctx.beginPath();
  ctx.ellipse(0, 5, 11.5, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  // Arms: pumping when running, thrown up in celebration, spread for a keeper.
  ctx.strokeStyle = p.skin;
  ctx.lineWidth = 5;
  for (const side of [-1, 1]) {
    let hx, hy;
    if (celebrating) { hx = side * 17; hy = -26; }
    else if (p.role === 'GK') { hx = side * 19; hy = -4 + Math.sin(state.time * 3 + side) * 2; }
    else {
      const swing = speed > 20 ? Math.sin(runPhase + (side > 0 ? Math.PI : 0)) * 7 : 0;
      hx = side * 15 + Math.cos(p.face) * swing;
      hy = 2 + Math.sin(p.face) * swing * 0.5;
    }
    ctx.beginPath();
    ctx.moveTo(side * 10, -8);
    ctx.lineTo(hx, hy);
    ctx.stroke();
    if (p.role === 'GK') {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(hx, hy, 4.6, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Shirt with trim stripe and squad number.
  ctx.fillStyle = kit.shirt;
  ctx.beginPath();
  ctx.ellipse(0, -5, 13.5, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = kit.shirtDark;
  ctx.beginPath();
  ctx.ellipse(0, 1.5, 13.5, 6, 0, 0, Math.PI);
  ctx.fill();
  ctx.fillStyle = kit.trim;
  ctx.fillRect(-13.5, -3.5, 27, 3.6);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(p.number, 0, -9);
  // Head and hair.
  ctx.fillStyle = p.skin;
  ctx.beginPath(); ctx.arc(0, -21, 7.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = p.hair;
  ctx.beginPath(); ctx.arc(0, -23.4, 7.4, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  ctx.restore();

  // Name plate for the controlled player and the carrier (match only).
  if (state.screen === 'match' && (p === state.controlled || state.ball.owner === p)) {
    ctx.font = 'bold 12px "Trebuchet MS", sans-serif';
    const label = `${p.number} ${p.name}`;
    const w = ctx.measureText(label).width + 12;
    ctx.fillStyle = 'rgba(6,18,28,0.78)';
    ctx.beginPath();
    ctx.roundRect(p.x - w / 2, p.y - 62, w, 17, 8);
    ctx.fill();
    ctx.fillStyle = p === state.controlled ? '#ffd94d' : '#ffffff';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, p.x, p.y - 53);
  }
  if (p.yellow > 0) {
    ctx.fillStyle = '#ffd94d';
    ctx.fillRect(p.x + 12, p.y - 34, 7, 10);
  }
}

export function drawPlayers(ctx, state) {
  const all = [...state.squads[0], ...state.squads[1]]
    .sort((a, b) => a.y - b.y);
  for (const p of all) drawPlayer(ctx, state, p);
}

export function drawAimArrow(ctx, state, input) {
  const carrier = state.ball.owner;
  if (!carrier || carrier.team !== state.playerTeam || state.phase !== 'play') return;
  const angle = Math.atan2(input.mouseY - carrier.y, input.mouseX - carrier.x);
  const power = state.charging ? 46 + state.charge * 120 : 52;
  const x2 = carrier.x + Math.cos(angle) * power;
  const y2 = carrier.y + Math.sin(angle) * power;
  ctx.strokeStyle = state.charging
    ? (state.charge > 0.82 ? 'rgba(255,90,70,0.95)' : 'rgba(255,217,77,0.95)')
    : 'rgba(255,255,255,0.55)';
  ctx.lineWidth = state.charging ? 5 : 3;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(carrier.x + Math.cos(angle) * 20, carrier.y + Math.sin(angle) * 20);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = ctx.strokeStyle;
  ctx.save();
  ctx.translate(x2, y2);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(11, 0); ctx.lineTo(-4, -7); ctx.lineTo(-4, 7);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}
