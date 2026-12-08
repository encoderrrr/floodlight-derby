// ai.js — where every non-controlled player runs: formation shape that
// shifts with the ball, pressing, marking, support runs, the opponent
// carrier's choices, and goalkeeper positioning.

import { PITCH } from './teams.js';
import { clamp, dist } from './physics.js';
import { homeSpot, goalX, ownGoalX, rng } from './match.js';

const BASE_SPEED = 178;

function setIntent(player, tx, ty, speed) {
  const dx = tx - player.x, dy = ty - player.y;
  const d = Math.hypot(dx, dy);
  if (d < 6) { player.intentX = 0; player.intentY = 0; player.intentSpeed = 0; return; }
  player.intentX = dx / d;
  player.intentY = dy / d;
  player.intentSpeed = speed * clamp(d / 70, 0.25, 1);
}

// Formation spot pulled toward the ball: the whole team slides as one.
function shapeSpot(state, player) {
  const home = homeSpot(state, player);
  const ballPullX = (state.ball.x - PITCH.cx) * 0.34;
  const ballPullY = (state.ball.y - PITCH.cy) * 0.16;
  const dir = state.attackDir[player.team];
  const weHaveIt = state.ball.owner && state.ball.owner.team === player.team;
  const pushUp = weHaveIt ? dir * 46 : -dir * 26;
  return {
    x: clamp(home.x + ballPullX + (player.role === 'GK' ? 0 : pushUp), PITCH.left + 18, PITCH.right - 18),
    y: clamp(home.y + ballPullY, PITCH.top + 20, PITCH.bottom - 20),
  };
}

function goalkeeperIntent(state, gk) {
  const gx = ownGoalX(state, gk.team);
  const dir = state.attackDir[gk.team];
  const ball = state.ball;
  const ballDist = Math.abs(ball.x - gx);
  // Come off the line as the ball gets closer; track its height up the pitch.
  const out = clamp(120 - ballDist * 0.16, 14, 58);
  let tx = gx + dir * out;
  let ty = PITCH.cy + (ball.y - PITCH.cy) * clamp(1 - ballDist / 900, 0.25, 0.78);
  // Rush a loose ball rolling into the box.
  if (!ball.owner && ballDist < 170 && Math.hypot(ball.vx, ball.vy) < 260 &&
      Math.abs(ball.y - PITCH.cy) < PITCH.boxH / 2) {
    tx = ball.x; ty = ball.y;
  }
  const pace = gk.team === state.playerTeam ? 1.02 : state.difficulty.aiPace;
  setIntent(gk, tx, ty, BASE_SPEED * pace);
}

export function planIntents(state, dt) {
  const ball = state.ball;
  const carrier = ball.owner;
  for (const team of [0, 1]) {
    const squad = state.squads[team];
    const isPlayerTeam = team === state.playerTeam;
    const pace = isPlayerTeam ? 1.0 : state.difficulty.aiPace;
    // Rank outfielders by distance to the ball for pressing duties.
    const ranked = squad.filter((p) => p.role !== 'GK')
      .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
    const presser = ranked[0];
    const cover = ranked[1];
    for (const p of squad) {
      if (p === state.controlled && state.phase === 'play') continue;
      if (p.role === 'GK') { goalkeeperIntent(state, p); continue; }
      if (p === carrier) continue; // carrierDecision drives him
      const shape = shapeSpot(state, p);
      let tx = shape.x, ty = shape.y;
      let speed = BASE_SPEED * p.home.pace * pace * (0.55 + p.stamina * 0.45);

      const loose = !carrier;
      const receiver = ball.receiver === p;
      if (receiver) {
        // Meet the pass.
        tx = ball.x + ball.vx * 0.18; ty = ball.y + ball.vy * 0.18;
        speed *= 1.12;
      } else if (loose && p === presser && dist(p.x, p.y, ball.x, ball.y) < 340) {
        tx = ball.x; ty = ball.y; speed *= 1.1;
      } else if (carrier && carrier.team !== team) {
        // Defending: nearest presses, second contains, rest hold shape.
        const pressRange = isPlayerTeam ? 250 : 330 * state.difficulty.aiPress;
        if (p === presser && dist(p.x, p.y, carrier.x, carrier.y) < pressRange) {
          // Approach goal-side so the carrier cannot simply run past.
          const gx = ownGoalX(state, team);
          tx = carrier.x + Math.sign(gx - carrier.x) * 16;
          ty = carrier.y;
          speed *= 1.13;
        } else if (p === cover) {
          tx = (carrier.x + ownGoalX(state, team)) / 2;
          ty = carrier.y * 0.6 + PITCH.cy * 0.4;
          speed *= 0.95;
        }
      } else if (carrier && carrier.team === team) {
        // Attacking support: wide men stretch, striker pins the last line.
        const dir = state.attackDir[team];
        if (p.role === 'RW' || p.role === 'AM') {
          tx = clamp(carrier.x + dir * 150, PITCH.left + 30, PITCH.right - 30);
          ty = p.home.fy < 0.5 ? PITCH.top + 74 : PITCH.bottom - 74;
          speed *= 1.05;
        } else if (p.role === 'ST') {
          tx = clamp(carrier.x + dir * 210, PITCH.left + 40, PITCH.right - 40);
          ty = PITCH.cy + Math.sin(state.time * 0.7 + p.index) * 60;
          speed *= 1.02;
        }
      }
      setIntent(p, tx, ty, speed);
    }
  }
}

// The AI carrier (always the opponent — a human teammate receiving a pass
// becomes the controlled player) dribbles, passes under pressure, shoots.
export function carrierDecision(state, dt) {
  const carrier = state.ball.owner;
  if (!carrier || carrier.team === state.playerTeam || carrier.role === 'GK') return null;
  const team = carrier.team;
  const dir = state.attackDir[team];
  const gx = goalX(state, team);
  const pace = state.difficulty.aiPace;
  carrier.decideT = (carrier.decideT || 0) - dt;

  // Nearest human defender shapes the dribble.
  let nearest = null, nearestD = 1e9;
  for (const p of state.squads[state.playerTeam]) {
    if (p.role === 'GK') continue;
    const d = dist(p.x, p.y, carrier.x, carrier.y);
    if (d < nearestD) { nearestD = d; nearest = p; }
  }
  const distToGoal = Math.abs(gx - carrier.x);
  const central = Math.abs(carrier.y - PITCH.cy) < 190;

  if (carrier.decideT <= 0) {
    carrier.decideT = 0.45 + rng(state) * 0.5;
    // Shoot when in range with a sight of goal.
    if (distToGoal < 300 && central && rng(state) < state.difficulty.aiShoot + (300 - distToGoal) / 600) {
      const aimY = PITCH.cy + (rng(state) < 0.5 ? -1 : 1) * (18 + rng(state) * 30);
      return {
        type: 'shoot', player: carrier,
        angle: Math.atan2(aimY - carrier.y, gx - carrier.x),
        power: clamp(0.45 + (300 - distToGoal) / 420, 0.4, 0.92),
      };
    }
    // Pass when pressed or when a mate is clearly better placed.
    if (nearestD < 92 || rng(state) < 0.3) {
      let best = null, bestScore = -1e9;
      for (const mate of state.squads[team]) {
        if (mate === carrier || mate.role === 'GK') continue;
        const forward = (mate.x - carrier.x) * dir;
        const open = Math.min(...state.squads[state.playerTeam]
          .map((p) => dist(p.x, p.y, mate.x, mate.y)));
        const score = forward * 1.1 + open * 0.8 - dist(carrier.x, carrier.y, mate.x, mate.y) * 0.25;
        if (score > bestScore) { bestScore = score; best = mate; }
      }
      if (best) {
        const through = (best.x - carrier.x) * dir > 120 && rng(state) < 0.4;
        return { type: 'pass', player: carrier, target: best, through };
      }
    }
  }

  // Dribble: toward goal, veering away from the nearest defender and
  // cutting inside from the wing.
  let tx = gx;
  let ty = PITCH.cy + clamp((carrier.y - PITCH.cy) * 0.55, -120, 120);
  if (nearest && nearestD < 130) {
    ty += (carrier.y < nearest.y ? -1 : 1) * 120;
    tx = carrier.x + dir * 190;
  }
  const sprint = nearestD > 150 || distToGoal < 260;
  setIntent(carrier, tx, ty, BASE_SPEED * carrier.home.pace * pace * (sprint ? 1.32 : 1.05));
  carrier.sprinting = sprint;
  return null;
}

export function goalkeeperDecision(state) {
  // Distribution timing lives in match.js (keeperDistribution); this hook
  // names the keeper's job for the source outline.
  return state.squads.map((squad) => squad[0].name);
}
