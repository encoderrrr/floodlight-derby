// physics.js — ball flight, friction, posts, goal lines and touchlines.
// The ball has a height (z) so shots rise, dip and can sail over the bar.

import { PITCH } from './teams.js';

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
export const lerp = (a, b, t) => a + (b - a) * t;

export function makeBall() {
  return {
    x: PITCH.cx, y: PITCH.cy, z: 0,
    vx: 0, vy: 0, vz: 0, spin: 0,
    owner: null,          // player dribbling it, or null when loose
    lastTouch: null,      // team index that touched it last
    receiver: null,       // intended receiver of a pass
    shotBy: null,         // player who struck it at goal
    dead: false,          // frozen for a restart / celebration
  };
}

export function strikeBall(ball, angle, power, lift = 0) {
  ball.vx = Math.cos(angle) * power;
  ball.vy = Math.sin(angle) * power;
  ball.vz = lift;
  ball.owner = null;
}

const POST_R = 5;
const BAR_Z = 34; // crossbar height in ball-z units

function postBounce(ball, px, py, events) {
  const d = dist(ball.x, ball.y, px, py);
  if (d > POST_R + 7 || ball.z > BAR_Z) return;
  const nx = (ball.x - px) / (d || 1), ny = (ball.y - py) / (d || 1);
  const dot = ball.vx * nx + ball.vy * ny;
  if (dot >= 0) return;
  ball.vx = (ball.vx - 2 * dot * nx) * 0.72;
  ball.vy = (ball.vy - 2 * dot * ny) * 0.72;
  ball.x = px + nx * (POST_R + 8);
  ball.y = py + ny * (POST_R + 8);
  ball.shotBy = null;
  events.push({ type: 'post' });
}

// Advance a loose ball one step. Returns event objects for match.js:
// goal (scoring side), out (which restart), post, bar.
export function stepBall(ball, dt) {
  const events = [];
  if (ball.owner || ball.dead) return events;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  ball.vz -= 620 * dt;
  if (ball.z <= 0) {
    ball.z = 0;
    if (ball.vz < -120) { ball.vz = -ball.vz * 0.42; events.push({ type: 'bounce' }); }
    else ball.vz = 0;
  }
  const friction = ball.z > 2 ? 0.12 : 1.55; // a rolling ball slows fast
  const damp = Math.exp(-friction * dt);
  ball.vx *= damp; ball.vy *= damp;
  if (Math.hypot(ball.vx, ball.vy) < 6 && ball.z === 0) { ball.vx = 0; ball.vy = 0; }
  ball.spin += Math.hypot(ball.vx, ball.vy) * dt * 0.05;

  // Goal posts at both ends.
  for (const gx of [PITCH.left, PITCH.right]) {
    postBounce(ball, gx, PITCH.cy - PITCH.goalHalf, events);
    postBounce(ball, gx, PITCH.cy + PITCH.goalHalf, events);
  }

  const inMouth = Math.abs(ball.y - PITCH.cy) < PITCH.goalHalf - 4;
  // Crossing a goal line.
  if (ball.x < PITCH.left - 6 || ball.x > PITCH.right + 6) {
    const leftSide = ball.x < PITCH.left;
    if (inMouth && ball.z < BAR_Z) {
      events.push({ type: 'goal', defendingTeamSide: leftSide ? 'left' : 'right' });
    } else if (inMouth && ball.z >= BAR_Z) {
      events.push({ type: 'overbar', side: leftSide ? 'left' : 'right' });
    } else {
      events.push({ type: 'behind', side: leftSide ? 'left' : 'right' });
    }
    return events;
  }
  // Crossing a touchline.
  if (ball.y < PITCH.top - 6 || ball.y > PITCH.bottom + 6) {
    events.push({ type: 'touch', side: ball.y < PITCH.top ? 'top' : 'bottom' });
  }
  return events;
}

// Keep a dribbling ball glued just ahead of its owner's boots.
export function dribbleSpot(player, sprinting) {
  const reach = sprinting ? 26 : 19;
  return {
    x: player.x + Math.cos(player.face) * reach,
    y: player.y + Math.sin(player.face) * reach,
  };
}

export function keepOnPitch(p, margin = 10) {
  p.x = clamp(p.x, PITCH.left - 34 + margin, PITCH.right + 34 - margin);
  p.y = clamp(p.y, PITCH.top - 26 + margin, PITCH.bottom + 26 - margin);
}
