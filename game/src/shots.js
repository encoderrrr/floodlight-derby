// shots.js — frozen ?shot= scenes used to take the entry screenshots with
// the game's own renderer: cover attack, team select, goal, full time.

import { PITCH } from './teams.js';
import { resetPositions, say } from './match.js';

function place(state, team, spots) {
  spots.forEach(([x, y], i) => {
    const p = state.squads[team][i];
    p.x = x; p.y = y; p.vx = 0; p.vy = 0;
  });
}

function baseMatch(state) {
  state.screen = 'match';
  state.phase = 'play';
  state.playerTeam = 0;
  state.attackDir = [1, -1];
  state.half = 2;
  resetPositions(state, 0);
  state.flash = null;
  state.banner = null;
  state.commentary = [];
}

// Mid-attack in the second half: Emberwick break toward the right goal,
// 2-1 up, clock running, both goals and both teams in frame.
function coverScene(state) {
  baseMatch(state);
  state.score = [2, 1];
  state.elapsed = state.length.seconds * (63.4 / 90);
  place(state, 0, [
    [128, 380], [420, 210], [380, 420], [430, 560],
    [610, 330], [760, 250], [880, 540], [820, 380],
  ]);
  place(state, 1, [
    [1152, 372], [980, 190], [1020, 400], [960, 570],
    [760, 470], [700, 180], [560, 580], [520, 300],
  ]);
  const carrier = state.squads[0][7];
  carrier.face = -0.18;
  carrier.stamina = 0.78;
  state.controlled = carrier;
  state.ball.owner = carrier;
  state.ball.lastTouch = 0;
  state.ball.x = carrier.x + 22;
  state.ball.y = carrier.y - 4;
  state.ball.spin = 2.2;
  state.charging = true;
  state.charge = 0.58;
  state.stats[0].passes = 14;
  say(state, 'Hart slipped him through the middle.');
  say(state, 'Flint drives at the Frostmere box — the away end holds its breath!');
  state.time = 4.2;
}

function goalScene(state) {
  baseMatch(state);
  state.score = [3, 1];
  state.elapsed = state.length.seconds * (78.2 / 90);
  place(state, 0, [
    [128, 380], [520, 220], [470, 440], [540, 570],
    [760, 320], [900, 260], [1010, 500], [1064, 400],
  ]);
  place(state, 1, [
    [1158, 430], [1010, 210], [1040, 330], [990, 560],
    [840, 470], [800, 190], [660, 570], [620, 310],
  ]);
  state.squads[1][0].dive = 0.6;
  state.squads[1][0].diveDir = 1;
  for (const p of state.squads[0]) if (p.role !== 'GK') p.celebrate = 2.4;
  state.controlled = state.squads[0][7];
  state.ball.owner = null;
  state.ball.dead = true;
  state.ball.x = PITCH.right + 14;
  state.ball.y = PITCH.cy + 34;
  state.ball.z = 10;
  state.phase = 'goal';
  state.banner = {
    title: 'GOAL!',
    sub: 'Jonah Flint scores for Emberwick Rovers — EMB 3-1 FRO',
    t: 3,
  };
  state.scorers = [
    { team: 0, name: 'Milo Hart', minute: 23 },
    { team: 1, name: 'Oskar Lindqvist', minute: 51 },
    { team: 0, name: 'Sander Pyke', minute: 63 },
    { team: 0, name: 'Jonah Flint', minute: 78 },
  ];
  // Confetti already in the air.
  let seed = 99;
  const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const colours = ['#c1272d', '#f5c542', '#ffffff', '#ffd94d'];
  state.confetti = Array.from({ length: 150 }, (_, i) => ({
    x: 180 + rand() * 920,
    y: 90 + rand() * 420,
    vx: 0, vy: 0, size: 4 + rand() * 6,
    colour: colours[i % colours.length],
    rot: rand() * Math.PI, life: 3,
  }));
  say(state, 'The kiln-town end is bouncing.');
  say(state, 'GOAL! Flint buries it in the far corner! EMB 3-1 FRO.');
  state.time = 7.7;
}

function fullTimeScene(state) {
  baseMatch(state);
  state.score = [3, 2];
  state.elapsed = state.length.seconds;
  state.phase = 'fulltime';
  state.possession = [118, 96];
  state.stats[0] = { shots: 11, onTarget: 6, fouls: 4, corners: 5, passes: 142 };
  state.stats[1] = { shots: 9, onTarget: 4, fouls: 6, corners: 3, passes: 121 };
  state.scorers = [
    { team: 0, name: 'Milo Hart', minute: 23 },
    { team: 1, name: 'Oskar Lindqvist', minute: 51 },
    { team: 0, name: 'Sander Pyke', minute: 63 },
    { team: 0, name: 'Jonah Flint', minute: 78 },
    { team: 1, name: 'Nils Verhoeven', minute: 87 },
  ];
  place(state, 0, [
    [150, 380], [430, 230], [400, 430], [450, 550],
    [620, 340], [700, 250], [760, 500], [820, 380],
  ]);
  place(state, 1, [
    [1130, 380], [900, 210], [880, 420], [910, 560],
    [700, 470], [640, 200], [560, 570], [540, 320],
  ]);
  state.ball.owner = null;
  state.ball.x = PITCH.cx;
  state.ball.y = PITCH.cy;
  say(state, 'Full time — Emberwick Rovers take the derby 3-2!');
  state.time = 11.3;
}

export function setupShot(state, name) {
  if (name === 'cover') coverScene(state);
  else if (name === 'goal') goalScene(state);
  else if (name === 'fulltime') fullTimeScene(state);
  else if (name === 'menu') {
    state.screen = 'menu';
    state.phase = 'menu';
    baseMatch(state);
    state.screen = 'menu';
    state.phase = 'menu';
    state.score = [0, 0];
    state.elapsed = 0;
    state.half = 1;
    state.commentary = ['Pick your colours, then kick off under the lights.'];
    state.time = 2.6;
  }
  return state;
}
