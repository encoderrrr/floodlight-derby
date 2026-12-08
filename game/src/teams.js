// teams.js — the two invented clubs, their kits, squads and formations.
// Everything here is original: no real club, player or badge is used.

export const PITCH = {
  left: 74, right: 1206, top: 104, bottom: 656,
  get width() { return this.right - this.left; },
  get height() { return this.bottom - this.top; },
  get cx() { return (this.left + this.right) / 2; },
  get cy() { return (this.top + this.bottom) / 2; },
  goalHalf: 58,          // half the goal mouth, in pixels
  boxW: 150, boxH: 300,  // penalty box
  sixW: 58, sixH: 170,   // six-yard box
  spot: 108,             // penalty spot distance from the goal line
};

export const TEAMS = [
  {
    id: 'emberwick',
    name: 'Emberwick Rovers',
    short: 'EMB',
    town: 'the kiln town under the ridge',
    motto: 'Strike while the iron sings',
    kit: { shirt: '#c1272d', shirtDark: '#8e1a20', trim: '#f5c542', shorts: '#1d2733', socks: '#c1272d', skin: ['#f2c79b', '#c98a5a', '#8a5a3b', '#f7d7b5'] },
    gkKit: { shirt: '#f5c542', shirtDark: '#c99a1e', trim: '#1d2733', shorts: '#1d2733', socks: '#f5c542' },
    crowd: ['#e8e3d8', '#c1272d', '#f5c542', '#7a2b30', '#e8b4a0'],
    banner: 'EMBERWICK',
    players: [
      ['1', 'Tomas Vale', 'GK'], ['2', 'Rurik Ash', 'RB'], ['5', 'Bram Kettle', 'CB'],
      ['6', 'Ivo Marlow', 'LB'], ['8', 'Felix Dorn', 'CM'], ['10', 'Milo Hart', 'AM'],
      ['7', 'Sander Pyke', 'RW'], ['9', 'Jonah Flint', 'ST'],
    ],
  },
  {
    id: 'frostmere',
    name: 'Frostmere Athletic',
    short: 'FRO',
    town: 'the lake port that freezes first',
    motto: 'Cold heads, quick feet',
    kit: { shirt: '#2e7fc2', shirtDark: '#1d5a8f', trim: '#ffffff', shorts: '#eef4f8', socks: '#2e7fc2', skin: ['#f7d7b5', '#a06a42', '#f2c79b', '#6e4630'] },
    gkKit: { shirt: '#39c26d', shirtDark: '#27894c', trim: '#0e2a1a', shorts: '#14202b', socks: '#39c26d' },
    crowd: ['#e8eef4', '#2e7fc2', '#bfe0f5', '#31506e', '#ffffff'],
    banner: 'FROSTMERE',
    players: [
      ['1', 'Elias Nord', 'GK'], ['3', 'Piotr Lenz', 'RB'], ['4', 'Hugo Strand', 'CB'],
      ['2', 'Ansel Reber', 'LB'], ['6', 'Caspar Wold', 'CM'], ['11', 'Leif Amsel', 'AM'],
      ['10', 'Nils Verhoeven', 'LW'], ['9', 'Oskar Lindqvist', 'ST'],
    ],
  },
];

// 8-a-side shape (1-3-3-1), home spots as fractions of the pitch for a
// team attacking left-to-right; match.js mirrors them for the other side.
export const FORMATION = [
  { role: 'GK', fx: 0.035, fy: 0.50, pace: 0.82 },
  { role: 'RB', fx: 0.20, fy: 0.16, pace: 0.97 },
  { role: 'CB', fx: 0.16, fy: 0.50, pace: 0.90 },
  { role: 'LB', fx: 0.20, fy: 0.84, pace: 0.97 },
  { role: 'CM', fx: 0.38, fy: 0.50, pace: 0.94 },
  { role: 'AM', fx: 0.52, fy: 0.34, pace: 1.00 },
  { role: 'RW', fx: 0.58, fy: 0.78, pace: 1.06 },
  { role: 'ST', fx: 0.68, fy: 0.50, pace: 1.03 },
];

export const DIFFICULTIES = [
  { id: 'friendly', label: 'Friendly', aiPace: 0.86, aiPress: 0.55, gkReach: 30, aiShoot: 0.30, blurb: 'A gentle derby. Learn the passing lanes.' },
  { id: 'derby', label: 'Derby Day', aiPace: 0.97, aiPress: 0.85, gkReach: 40, aiShoot: 0.48, blurb: 'The full floodlight derby, evenly matched.' },
  { id: 'cup', label: 'Cup Final', aiPace: 1.07, aiPress: 1.15, gkReach: 50, aiShoot: 0.62, blurb: 'They press in pairs and their keeper is a wall.' },
];

export const MATCH_LENGTHS = [
  { id: 'quick', label: '2 min', seconds: 120 },
  { id: 'classic', label: '4 min', seconds: 240 },
  { id: 'epic', label: '6 min', seconds: 360 },
];

export function makeSquad(teamIndex) {
  const team = TEAMS[teamIndex];
  return team.players.map(([number, name, role], i) => ({
    team: teamIndex, index: i, number, name, role,
    home: FORMATION[i],
    x: 0, y: 0, vx: 0, vy: 0, face: teamIndex === 0 ? 0 : Math.PI,
    stamina: 1, cooldown: 0, stumble: 0, slide: 0, dive: 0, diveDir: 0,
    celebrate: 0, yellow: 0, intentX: 0, intentY: 0, intentSpeed: 0,
    skin: team.kit.skin[i % team.kit.skin.length],
    hair: ['#2b1c12', '#5a3a1e', '#14100c', '#8a6a3a', '#3a3a3a'][i % 5],
  }));
}
