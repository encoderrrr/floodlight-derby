// hud.js — scoreboard and clock, stamina and shot-power bars, the radar,
// commentary ticker, banners, the team-select menu and the full-time card.

import { PITCH, TEAMS, DIFFICULTIES, MATCH_LENGTHS } from './teams.js';
import { clamp } from './physics.js';
import { gameClock } from './match.js';
import { roundRect } from './render-pitch.js';
import { drawShirt } from './render-players.js';

function panel(ctx, x, y, w, h, fill = 'rgba(6,18,28,0.82)') {
  ctx.fillStyle = fill;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 10);
  ctx.stroke();
}

function text(ctx, value, x, y, size, colour = '#ffffff', align = 'left', weight = 'bold') {
  ctx.font = `${weight} ${size}px "Trebuchet MS", sans-serif`;
  ctx.fillStyle = colour;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y);
}

export function drawScoreboard(ctx, state) {
  const clock = gameClock(state);
  panel(ctx, 18, 12, 430, 54);
  // Kit chips either side of the score.
  for (const team of [0, 1]) {
    const x = team === 0 ? 34 : 356;
    ctx.fillStyle = TEAMS[team].kit.shirt;
    roundRect(ctx, x, 24, 30, 30, 6); ctx.fill();
    ctx.fillStyle = TEAMS[team].kit.trim;
    ctx.fillRect(x, 37, 30, 5);
    text(ctx, TEAMS[team].short, team === 0 ? 74 : 346, 40, 21, '#ffffff', team === 0 ? 'left' : 'right');
  }
  text(ctx, `${state.score[0]} - ${state.score[1]}`, 233, 40, 30, '#ffd94d', 'center');
  // Clock pill.
  panel(ctx, 462, 12, 150, 54, 'rgba(6,18,28,0.88)');
  text(ctx, clock.text, 537, 33, 26, '#ffffff', 'center');
  text(ctx, state.phase === 'fulltime' ? 'FULL TIME' : `${state.half === 1 ? '1ST' : '2ND'} HALF · ${state.difficulty.label.toUpperCase()}`,
    537, 56, 11, '#9fd0e8', 'center');
  // Who you are, top right.
  panel(ctx, 1006, 12, 256, 54);
  text(ctx, `YOU: ${TEAMS[state.playerTeam].name.toUpperCase()}`, 1134, 31, 14,
    TEAMS[state.playerTeam].kit.trim === '#ffffff' ? '#bfe0f5' : '#ffd94d', 'center');
  text(ctx, `attacking ${state.attackDir[state.playerTeam] > 0 ? 'right ▶' : '◀ left'}`, 1134, 52, 12, '#cfe6f2', 'center', 'normal');
}

export function drawBars(ctx, state) {
  const me = state.controlled;
  if (!me || state.screen !== 'match') return;
  panel(ctx, 18, 612, 238, 76);
  text(ctx, `${me.number} ${me.name}`, 32, 630, 14, '#ffd94d');
  text(ctx, 'STAMINA', 32, 652, 10, '#9fd0e8');
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  roundRect(ctx, 92, 646, 148, 11, 5); ctx.fill();
  ctx.fillStyle = me.stamina > 0.45 ? '#39c26d' : '#e2543e';
  roundRect(ctx, 92, 646, 148 * clamp(me.stamina, 0, 1), 11, 5); ctx.fill();
  text(ctx, 'SHOT', 32, 674, 10, '#9fd0e8');
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  roundRect(ctx, 92, 668, 148, 11, 5); ctx.fill();
  if (state.charging || state.charge > 0) {
    ctx.fillStyle = state.charge > 0.82 ? '#ff5a46' : '#ffd94d';
    roundRect(ctx, 92, 668, 148 * clamp(state.charge, 0, 1), 11, 5); ctx.fill();
  }
  // Sweet-spot marker on the shot bar.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(92 + 148 * 0.82, 666, 2, 15);
}

export function drawRadar(ctx, state) {
  const x = 1024, y = 596, w = 238, h = 92;
  panel(ctx, x, y, w, h, 'rgba(8,34,22,0.85)');
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x + 10, y + 10, w - 20, h - 20);
  line(ctx, x + w / 2, y + 10, x + w / 2, y + h - 10);
  ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, 13, 0, Math.PI * 2); ctx.stroke();
  const mapX = (px) => x + 10 + ((px - PITCH.left) / PITCH.width) * (w - 20);
  const mapY = (py) => y + 10 + ((py - PITCH.top) / PITCH.height) * (h - 20);
  for (const squad of state.squads) {
    for (const p of squad) {
      ctx.fillStyle = p === state.controlled ? '#ffd94d' : TEAMS[p.team].kit.shirt;
      ctx.beginPath();
      ctx.arc(mapX(p.x), mapY(p.y), p === state.controlled ? 4.4 : 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(mapX(state.ball.x), mapY(state.ball.y), 3, 0, Math.PI * 2); ctx.fill();
}

function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
}

export function drawTicker(ctx, state) {
  ctx.fillStyle = 'rgba(4,12,20,0.92)';
  ctx.fillRect(0, 692, 1280, 28);
  ctx.fillStyle = '#c1272d';
  ctx.fillRect(0, 692, 128, 28);
  text(ctx, 'DERBY LIVE', 64, 707, 13, '#ffffff', 'center');
  const latest = state.commentary[0] || '';
  const previous = state.commentary[1] || '';
  text(ctx, latest, 142, 707, 14, '#ffffff');
  const w = ctx.measureText(latest).width;
  if (previous) text(ctx, `·  ${previous}`, 152 + w, 707, 13, '#8fb8cc', 'left', 'normal');
}

export function drawControlsHint(ctx, state) {
  if (state.phase !== 'play') return;
  const carrier = state.ball.owner;
  const hint = carrier && carrier.team === state.playerTeam
    ? 'WASD dribble · Shift sprint · J pass · K through ball · hold L shoot · click a mate to pass'
    : 'WASD run · Space switch player · J tackle · K slide tackle · P pause · M mute';
  panel(ctx, 330, 656, 620, 30, 'rgba(6,18,28,0.66)');
  text(ctx, hint, 640, 672, 13.5, '#e8f2f8', 'center', 'normal');
}

export function drawBanner(ctx, state) {
  const banner = state.banner || state.flash;
  if (!banner) return;
  const isGoal = banner.title === 'GOAL!';
  const scale = isGoal ? 1 + Math.sin(state.time * 9) * 0.035 : 1;
  ctx.save();
  ctx.translate(640, 300);
  ctx.scale(scale, scale);
  panel(ctx, -330, -74, 660, 148, isGoal ? 'rgba(120,18,24,0.92)' : 'rgba(6,18,28,0.9)');
  ctx.strokeStyle = isGoal ? '#ffd94d' : 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 3;
  roundRect(ctx, -330, -74, 660, 148, 12);
  ctx.stroke();
  text(ctx, banner.title, 0, -26, isGoal ? 76 : 56, isGoal ? '#ffd94d' : '#ffffff', 'center');
  text(ctx, banner.sub, 0, 36, 20, '#e8f2f8', 'center', 'normal');
  ctx.restore();
}

export function drawPause(ctx) {
  ctx.fillStyle = 'rgba(4,10,18,0.62)';
  ctx.fillRect(0, 0, 1280, 720);
  panel(ctx, 440, 250, 400, 210);
  text(ctx, 'PAUSED', 640, 300, 42, '#ffffff', 'center');
  text(ctx, 'P or Esc — resume', 640, 352, 17, '#cfe6f2', 'center', 'normal');
  text(ctx, 'R — restart the match', 640, 384, 17, '#cfe6f2', 'center', 'normal');
  text(ctx, 'M — sound on/off', 640, 416, 17, '#cfe6f2', 'center', 'normal');
}

function statRow(ctx, label, left, right, y) {
  text(ctx, String(left), 470, y, 18, '#ffffff', 'right');
  text(ctx, label, 640, y, 15, '#9fd0e8', 'center', 'normal');
  text(ctx, String(right), 810, y, 18, '#ffffff', 'left');
}

export function drawFullTime(ctx, state) {
  ctx.fillStyle = 'rgba(4,10,18,0.55)';
  ctx.fillRect(0, 0, 1280, 720);
  panel(ctx, 330, 108, 620, 492, 'rgba(6,18,28,0.94)');
  text(ctx, 'FULL TIME', 640, 152, 40, '#ffd94d', 'center');
  const winner = state.score[0] === state.score[1] ? null : (state.score[0] > state.score[1] ? 0 : 1);
  text(ctx, winner === null ? 'Honours even in the derby'
    : winner === state.playerTeam ? `${TEAMS[winner].name} win the derby — yours!`
    : `${TEAMS[winner].name} take the derby`,
  640, 192, 19, '#ffffff', 'center', 'normal');
  for (const team of [0, 1]) {
    const x = team === 0 ? 470 : 810;
    drawShirt(ctx, x, 258, TEAMS[team].kit, TEAMS[team].short, 1.5);
    text(ctx, TEAMS[team].name, x, 312, 17, '#ffffff', 'center');
    text(ctx, String(state.score[team]), x, 348, 44, '#ffd94d', 'center');
  }
  text(ctx, '—', 640, 348, 36, '#9fd0e8', 'center');
  const totalPossession = Math.max(1, state.possession[0] + state.possession[1]);
  statRow(ctx, 'Possession',
    `${Math.round((state.possession[0] / totalPossession) * 100)}%`,
    `${Math.round((state.possession[1] / totalPossession) * 100)}%`, 402);
  statRow(ctx, 'Shots (on target)',
    `${state.stats[0].shots} (${state.stats[0].onTarget})`,
    `${state.stats[1].shots} (${state.stats[1].onTarget})`, 432);
  statRow(ctx, 'Passes', state.stats[0].passes, state.stats[1].passes, 462);
  statRow(ctx, 'Corners', state.stats[0].corners, state.stats[1].corners, 492);
  statRow(ctx, 'Fouls', state.stats[0].fouls, state.stats[1].fouls, 522);
  const scorers = state.scorers.length
    ? state.scorers.map((s) => `${s.name} ${s.minute}'`).join('  ·  ')
    : 'No goals — the keepers ruled the night.';
  text(ctx, scorers, 640, 556, 14.5, '#cfe6f2', 'center', 'normal');
  text(ctx, 'Press R for a rematch · Esc for team select', 640, 584, 14, '#8fb8cc', 'center', 'normal');
}

// ---- Team-select menu ------------------------------------------------------

export function drawMenu(ctx, state, input) {
  state.menuButtons = [];
  ctx.fillStyle = 'rgba(4,12,22,0.45)';
  ctx.fillRect(0, 0, 1280, 720);
  text(ctx, 'FLOODLIGHT DERBY', 640, 96, 62, '#ffffff', 'center');
  text(ctx, 'Emberwick Rovers v Frostmere Athletic — one town, two colours, ninety minutes',
    640, 138, 18, '#cfe6f2', 'center', 'normal');

  // Team cards.
  TEAMS.forEach((team, i) => {
    const x = i === 0 ? 150 : 700;
    const selected = state.playerTeam === i;
    panel(ctx, x, 176, 430, 252, selected ? 'rgba(10,32,48,0.96)' : 'rgba(6,18,28,0.86)');
    if (selected) {
      ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 3.5;
      roundRect(ctx, x, 176, 430, 252, 10); ctx.stroke();
    }
    drawShirt(ctx, x + 66, 256, team.kit, '9', 2.1);
    drawShirt(ctx, x + 66, 348, team.gkKit, '1', 1.4);
    text(ctx, team.name, x + 268, 216, 25, '#ffffff', 'center');
    text(ctx, team.town, x + 268, 246, 14.5, '#9fd0e8', 'center', 'normal');
    text(ctx, `“${team.motto}”`, x + 268, 274, 15, '#ffd94d', 'center', 'normal');
    const stars = team.players.slice(5).map((p) => `${p[0]} ${p[1]}`).join(' · ');
    text(ctx, stars, x + 268, 312, 13.5, '#e8f2f8', 'center', 'normal');
    text(ctx, selected ? '★ YOUR TEAM' : 'Click to play as them', x + 268, 356, 16,
      selected ? '#ffd94d' : '#8fb8cc', 'center');
    text(ctx, '1-3-3-1 · eight a side under the lights', x + 268, 390, 13, '#8fb8cc', 'center', 'normal');
    state.menuButtons.push({ x, y: 176, w: 430, h: 252, action: 'team', value: i });
  });
  text(ctx, 'VS', 640, 302, 34, '#ffd94d', 'center');

  // Difficulty and match length pills.
  text(ctx, 'DIFFICULTY', 300, 462, 14, '#9fd0e8', 'center');
  DIFFICULTIES.forEach((diff, i) => {
    const x = 150 + i * 148;
    const selected = state.difficulty === diff;
    panel(ctx, x, 478, 138, 40, selected ? 'rgba(193,39,45,0.92)' : 'rgba(6,18,28,0.86)');
    text(ctx, diff.label, x + 69, 499, 16, '#ffffff', 'center');
    state.menuButtons.push({ x, y: 478, w: 138, h: 40, action: 'difficulty', value: i });
  });
  text(ctx, state.difficulty.blurb, 372, 540, 14, '#cfe6f2', 'center', 'normal');
  text(ctx, 'MATCH LENGTH', 980, 462, 14, '#9fd0e8', 'center');
  MATCH_LENGTHS.forEach((len, i) => {
    const x = 790 + i * 132;
    const selected = state.length === len;
    panel(ctx, x, 478, 122, 40, selected ? 'rgba(46,127,194,0.92)' : 'rgba(6,18,28,0.86)');
    text(ctx, len.label, x + 61, 499, 16, '#ffffff', 'center');
    state.menuButtons.push({ x, y: 478, w: 122, h: 40, action: 'length', value: i });
  });
  text(ctx, 'Two halves, ends switch at half time', 980, 540, 14, '#cfe6f2', 'center', 'normal');

  // Kick-off button.
  const hover = input && input.mouseX > 490 && input.mouseX < 790 && input.mouseY > 574 && input.mouseY < 640;
  panel(ctx, 490, 574, 300, 66, hover ? 'rgba(57,194,109,0.98)' : 'rgba(39,137,76,0.95)');
  text(ctx, '▶  KICK OFF', 640, 608, 30, '#ffffff', 'center');
  state.menuButtons.push({ x: 490, y: 574, w: 300, h: 66, action: 'kickoff', value: 0 });

  text(ctx, 'WASD move · Shift sprint · J pass / tackle · K through ball / slide · hold L shoot · Space switch · mouse aims, click passes',
    640, 672, 14.5, '#e8f2f8', 'center', 'normal');
}
