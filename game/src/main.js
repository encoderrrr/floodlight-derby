// main.js — boots Floodlight Derby, runs the frame loop, turns keyboard
// and mouse into match actions, and draws pitch, players and HUD.

import { TEAMS, DIFFICULTIES, MATCH_LENGTHS } from './teams.js';
import { dist } from './physics.js';
import {
  createMatch, startMatch, updateMatch, keeperDistribution, switchPlayer,
  playerPass, playerShoot, playerTackle, strikePenalty,
} from './match.js';
import { createInput } from './input.js';
import { drawStadium, drawPitch, drawConfetti } from './render-pitch.js';
import { drawPlayers, drawBall, drawAimArrow } from './render-players.js';
import {
  drawScoreboard, drawBars, drawRadar, drawTicker, drawControlsHint,
  drawBanner, drawPause, drawFullTime, drawMenu,
} from './hud.js';
import { setupShot } from './shots.js';
import { startAudio, setMuted, isMuted, sfx } from './audio.js';

const canvas = document.getElementById('pitch');
const ctx = canvas.getContext('2d');
const state = createMatch();
const input = createInput(canvas);
const shotName = new URLSearchParams(location.search).get('shot');
if (shotName) {
  setupShot(state, shotName);
  input.mouseX = 1146; // aim arrow toward the far corner in frozen scenes
  input.mouseY = 336;
}
else {
  // Idle kick-off shape behind the menu.
  setupShot(state, 'menu');
}

let last = performance.now();
let pausedFrom = null;

function aimAngle() {
  const carrier = state.ball.owner;
  const from = carrier || state.controlled;
  if (!from) return 0;
  // Keyboard aim: movement direction wins, else the mouse points the pass.
  if (input.axisX !== 0 || input.axisY !== 0) return Math.atan2(input.axisY, input.axisX);
  return input.aimAngleFrom(from.x, from.y);
}

function handlePressed(pressed) {
  for (const key of pressed) {
    if (key === 'm') { setMuted(!isMuted()); continue; }
    if (state.screen === 'menu') {
      if (key === 'enter' || key === ' ') { startAudio(); startMatch(state); }
      if (key === 'a' || key === 'arrowleft') state.playerTeam = 0;
      if (key === 'd' || key === 'arrowright') state.playerTeam = 1;
      continue;
    }
    if (key === 'p' || key === 'escape') {
      if (state.phase === 'paused') { state.phase = pausedFrom || 'play'; }
      else if (state.phase === 'fulltime' && key === 'escape') {
        state.screen = 'menu'; state.phase = 'menu'; setupShot(state, 'menu');
      } else if (state.phase !== 'fulltime') {
        pausedFrom = state.phase;
        state.phase = 'paused';
      }
      continue;
    }
    if (key === 'r' && state.screen === 'match') { startAudio(); startMatch(state); continue; }
    if (state.phase === 'penalty' && state.penalty && state.penalty.team === state.playerTeam) {
      if (key === 'l' || key === 'c') {
        const aimY = input.mouseY;
        strikePenalty(state, aimY);
      }
      continue;
    }
    if (state.phase !== 'play') continue;
    const carrier = state.ball.owner;
    const ours = carrier && carrier.team === state.playerTeam;
    if (key === ' ' || key === 'q') switchPlayer(state);
    else if (key === 'j' || key === 'z') {
      if (ours) playerPass(state, aimAngle(), false);
      else playerTackle(state, false);
    } else if (key === 'k' || key === 'x') {
      if (ours) playerPass(state, aimAngle(), true);
      else playerTackle(state, true);
    }
  }
}

function handleClicks(clicks) {
  for (const click of clicks) {
    startAudio();
    if (state.screen === 'menu') {
      for (const button of state.menuButtons || []) {
        if (click.x >= button.x && click.x <= button.x + button.w &&
            click.y >= button.y && click.y <= button.y + button.h) {
          sfx.click();
          if (button.action === 'team') state.playerTeam = button.value;
          if (button.action === 'difficulty') state.difficulty = DIFFICULTIES[button.value];
          if (button.action === 'length') state.length = MATCH_LENGTHS[button.value];
          if (button.action === 'kickoff') startMatch(state);
        }
      }
      continue;
    }
    if (state.phase === 'penalty' && state.penalty && state.penalty.team === state.playerTeam) {
      strikePenalty(state, click.y);
      continue;
    }
    if (state.phase !== 'play') continue;
    const carrier = state.ball.owner;
    if (carrier && carrier.team === state.playerTeam) {
      // Click a team-mate to pass straight to him; right-click through ball.
      let mate = null, bestD = 44;
      for (const p of state.squads[state.playerTeam]) {
        if (p === carrier || p.role === 'GK') continue;
        const d = dist(p.x, p.y, click.x, click.y);
        if (d < bestD) { bestD = d; mate = p; }
      }
      if (mate) { playerPass(state, 0, click.button === 2, mate); continue; }
      if (click.button === 2) {
        playerPass(state, Math.atan2(click.y - carrier.y, click.x - carrier.x), true);
        continue;
      }
    }
    // Otherwise the controlled player runs to the clicked spot.
    state.moveTarget = { x: click.x, y: click.y };
  }
}

function updateShooting(dt) {
  const carrier = state.ball.owner;
  const ours = carrier && carrier.team === state.playerTeam;
  if (state.phase === 'play' && ours && input.shootHeld()) {
    state.charging = true;
    state.charge = Math.min(1, state.charge + dt * 1.35);
  } else if (state.charging) {
    if (ours && state.phase === 'play') playerShoot(state, aimAngle(), Math.max(0.18, state.charge));
    state.charging = false;
    state.charge = 0;
  }
}

function draw() {
  drawStadium(ctx, state);
  drawPitch(ctx, state);
  drawAimArrow(ctx, state, input);
  drawPlayers(ctx, state);
  drawBall(ctx, state.ball);
  drawConfetti(ctx, state);
  if (state.screen === 'menu') {
    drawMenu(ctx, state, input);
  } else {
    drawScoreboard(ctx, state);
    if (state.phase !== 'fulltime') {
      drawBars(ctx, state);
      drawRadar(ctx, state);
    }
    drawControlsHint(ctx, state);
    drawBanner(ctx, state);
    if (state.phase === 'paused') drawPause(ctx);
    if (state.phase === 'fulltime') drawFullTime(ctx, state);
  }
  drawTicker(ctx, state);
}

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shotName) {
    const { pressed, clicks } = input.poll();
    if (pressed.length) startAudio();
    handlePressed(pressed);
    handleClicks(clicks);
    if (state.screen === 'match' && state.phase !== 'paused') {
      updateShooting(dt);
      updateMatch(state, dt, input);
      keeperDistribution(state, dt);
    } else {
      state.time += dt;
    }
  }
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Small handle for automated playtests: read state, start, fast-forward.
window.__derby = {
  state,
  start: () => startMatch(state),
  teams: TEAMS.map((t) => t.name),
};
