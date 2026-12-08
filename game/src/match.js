// match.js — the match state machine: kick-offs, goals, restarts, fouls,
// penalties, the clock, halves and full time. Player actions (pass, through
// ball, shot, tackle) live here too; ai.js only decides where players run.

import { PITCH, TEAMS, DIFFICULTIES, MATCH_LENGTHS, makeSquad } from './teams.js';
import { makeBall, stepBall, strikeBall, dribbleSpot, keepOnPitch, clamp, dist } from './physics.js';
import { planIntents, carrierDecision, goalkeeperDecision } from './ai.js';
import { sfx, crowdSwell } from './audio.js';

export function createMatch() {
  return {
    screen: 'menu',            // menu | match
    phase: 'menu',             // play | banner | goal | penalty | halftime | fulltime | paused
    playerTeam: 0,
    difficulty: DIFFICULTIES[1],
    length: MATCH_LENGTHS[1],
    squads: [makeSquad(0), makeSquad(1)],
    ball: makeBall(),
    score: [0, 0],
    half: 1,
    elapsed: 0,                // real seconds played
    attackDir: [1, -1],        // team 0 attacks right in the first half
    controlled: null,
    charge: 0, charging: false,
    banner: null, flash: null,
    pendingRestart: null,
    penalty: null,
    scorers: [],
    commentary: ['Welcome to the Floodlight Derby.'],
    stats: [freshStats(), freshStats()],
    possession: [0, 0],
    confetti: [],
    time: 0,
    lastScorer: null,
    moveTarget: null,
    seed: 7,
  };
}

function freshStats() { return { shots: 0, onTarget: 0, fouls: 0, corners: 0, passes: 0 }; }

export function rng(state) {
  state.seed = (state.seed * 1103515245 + 12345) % 2147483648;
  return state.seed / 2147483648;
}

export function goalX(state, team) {
  // The goal this team attacks.
  return state.attackDir[team] > 0 ? PITCH.right : PITCH.left;
}
export function ownGoalX(state, team) {
  return state.attackDir[team] > 0 ? PITCH.left : PITCH.right;
}
export function gameClock(state) {
  const minutes = (state.elapsed / state.length.seconds) * 90;
  const m = Math.floor(minutes);
  const s = Math.floor((minutes - m) * 60);
  return { minutes, text: `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` };
}

export function say(state, line) {
  state.commentary.unshift(line);
  state.commentary = state.commentary.slice(0, 4);
}

function homeSpot(state, player) {
  const dir = state.attackDir[player.team];
  const fx = dir > 0 ? player.home.fx : 1 - player.home.fx;
  return {
    x: PITCH.left + fx * PITCH.width,
    y: PITCH.top + player.home.fy * PITCH.height,
  };
}
export { homeSpot };

export function resetPositions(state, kickoffTeam) {
  for (const squad of state.squads) {
    for (const p of squad) {
      const spot = homeSpot(state, p);
      p.x = spot.x; p.y = spot.y; p.vx = 0; p.vy = 0;
      p.face = state.attackDir[p.team] > 0 ? 0 : Math.PI;
      p.cooldown = 0; p.stumble = 0; p.slide = 0; p.dive = 0; p.celebrate = 0;
    }
  }
  const taker = state.squads[kickoffTeam][7];
  taker.x = PITCH.cx - state.attackDir[kickoffTeam] * 14;
  taker.y = PITCH.cy;
  const partner = state.squads[kickoffTeam][5];
  partner.x = PITCH.cx - state.attackDir[kickoffTeam] * 52;
  partner.y = PITCH.cy + 34;
  state.ball = makeBall();
  state.ball.owner = taker;
  state.ball.lastTouch = kickoffTeam;
  state.ball.x = PITCH.cx; state.ball.y = PITCH.cy;
  if (kickoffTeam === state.playerTeam) state.controlled = taker;
  else state.controlled = nearestOutfield(state, state.playerTeam, PITCH.cx, PITCH.cy);
}

export function startMatch(state) {
  state.squads = [makeSquad(0), makeSquad(1)];
  state.score = [0, 0];
  state.half = 1;
  state.elapsed = 0;
  state.attackDir = [1, -1];
  state.scorers = [];
  state.stats = [freshStats(), freshStats()];
  state.possession = [0, 0];
  state.confetti = [];
  state.screen = 'match';
  state.phase = 'play';
  state.commentary = [];
  resetPositions(state, state.playerTeam);
  say(state, `${TEAMS[0].name} v ${TEAMS[1].name} — the derby is under way!`);
  say(state, `You are ${TEAMS[state.playerTeam].name}. Attack the goal on the ${state.attackDir[state.playerTeam] > 0 ? 'right' : 'left'}.`);
  state.flash = { title: 'KICK-OFF', sub: `${TEAMS[state.playerTeam].name} to attack`, t: 1.6 };
  sfx.whistle(1);
  crowdSwell(0.12, 2.5);
}

export function nearestOutfield(state, team, x, y, exclude = null) {
  let best = null, bestD = 1e9;
  for (const p of state.squads[team]) {
    if (p.role === 'GK' || p === exclude) continue;
    const d = dist(p.x, p.y, x, y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

export function switchPlayer(state) {
  const next = nearestOutfield(state, state.playerTeam, state.ball.x, state.ball.y, state.controlled);
  if (next) state.controlled = next;
}

// ---- Ball actions shared by the human and the AI -------------------------

export function executePass(state, passer, target, through = false) {
  const ball = state.ball;
  const lead = through ? 0.55 : 0.22;
  const tx = target.x + target.vx * lead + (through ? state.attackDir[passer.team] * 90 : 0);
  const ty = target.y + target.vy * lead;
  const d = dist(passer.x, passer.y, tx, ty);
  const power = clamp(d * 1.9, 240, through ? 620 : 540);
  strikeBall(ball, Math.atan2(ty - passer.y, tx - passer.x), power, through ? 55 : 0);
  ball.receiver = target;
  ball.lastTouch = passer.team;
  ball.shotBy = null;
  state.stats[passer.team].passes++;
  sfx.pass();
}

export function executeShot(state, shooter, angle, power01) {
  const ball = state.ball;
  const power = 430 + power01 * 380;
  const lift = power01 > 0.82 ? 210 + (power01 - 0.82) * 700 : 40 + power01 * 120;
  strikeBall(ball, angle, power, lift);
  ball.shotBy = shooter;
  ball.receiver = null;
  ball.lastTouch = shooter.team;
  state.stats[shooter.team].shots++;
  sfx.kick(0.4 + power01 * 0.6);
  crowdSwell(0.05, 1.2);
}

function pickPassTarget(state, passer, aimAngle, through) {
  let best = null, bestScore = -1e9;
  for (const mate of state.squads[passer.team]) {
    if (mate === passer || mate.role === 'GK') continue;
    const d = dist(passer.x, passer.y, mate.x, mate.y);
    const angle = Math.atan2(mate.y - passer.y, mate.x - passer.x);
    let diff = Math.abs(angle - aimAngle);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    const forward = (mate.x - passer.x) * state.attackDir[passer.team];
    const score = -diff * 260 - d * 0.35 + forward * (through ? 0.9 : 0.35);
    if (score > bestScore) { bestScore = score; best = mate; }
  }
  return best;
}

export function playerPass(state, aimAngle, through = false, clickedMate = null) {
  const carrier = state.ball.owner;
  if (!carrier || carrier.team !== state.playerTeam || state.phase !== 'play') return false;
  const target = clickedMate || pickPassTarget(state, carrier, aimAngle, through);
  if (!target) return false;
  executePass(state, carrier, target, through);
  say(state, through
    ? `${carrier.name} slides it through for ${target.name}!`
    : `${carrier.name} finds ${target.name}.`);
  return true;
}

export function playerShoot(state, aimAngle, power01) {
  const carrier = state.ball.owner;
  if (!carrier || carrier.team !== state.playerTeam || state.phase !== 'play') return false;
  executeShot(state, carrier, aimAngle, power01);
  say(state, `${carrier.name} lets fly!`);
  return true;
}

export function playerTackle(state, slide = false) {
  const me = state.controlled;
  const carrier = state.ball.owner;
  if (!me || state.phase !== 'play' || me.cooldown > 0) return;
  me.cooldown = slide ? 1.1 : 0.65;
  if (slide) me.slide = 0.45;
  const tx = carrier ? carrier.x : state.ball.x;
  const ty = carrier ? carrier.y : state.ball.y;
  const d = dist(me.x, me.y, tx, ty);
  me.face = Math.atan2(ty - me.y, tx - me.x);
  const lunge = slide ? 330 : 250;
  me.vx += Math.cos(me.face) * lunge;
  me.vy += Math.sin(me.face) * lunge;
  sfx.tackle();
  if (!carrier || carrier.team === state.playerTeam) return;
  const range = slide ? 62 : 42;
  if (d > range) { me.stumble = slide ? 0.8 : 0.35; return; }
  // Angle of approach: tackling from behind risks a foul.
  const behind = Math.cos(me.face - carrier.face) > 0.45;
  const foulChance = slide ? (behind ? 0.5 : 0.16) : (behind ? 0.18 : 0.04);
  if (rng(state) < foulChance) { commitFoul(state, me, carrier, slide); return; }
  const winChance = slide ? 0.82 : 0.72;
  if (rng(state) < winChance) {
    state.ball.owner = me;
    state.ball.lastTouch = me.team;
    state.ball.receiver = null;
    carrier.stumble = 0.5;
    say(state, `${me.name} wins it back for ${TEAMS[me.team].short}!`);
    crowdSwell(0.06, 1.4);
  } else {
    me.stumble = 0.6;
    say(state, `${carrier.name} rides the challenge!`);
  }
}

function commitFoul(state, fouler, victim, slide) {
  state.stats[fouler.team].fouls++;
  sfx.whistle(2);
  const inBox = Math.abs(victim.x - ownGoalX(state, fouler.team)) < PITCH.boxW &&
    Math.abs(victim.y - PITCH.cy) < PITCH.boxH / 2;
  let card = '';
  if (slide && rng(state) < 0.45) {
    fouler.yellow++;
    card = fouler.yellow > 1 ? ' — a second yellow, he walks!' : ' — yellow card.';
    sfx.card();
    if (fouler.yellow > 1) { fouler.x = PITCH.cx; fouler.y = PITCH.top - 30; fouler.stumble = 9999; }
  }
  if (inBox) {
    say(state, `PENALTY! ${fouler.name} brings down ${victim.name} in the box${card}`);
    setupPenalty(state, victim.team, victim);
  } else {
    say(state, `Free kick. ${fouler.name} catches ${victim.name}${card}`);
    setupRestart(state, {
      kind: 'freekick', team: victim.team, x: victim.x, y: victim.y,
      title: 'FREE KICK', sub: `${TEAMS[victim.team].name} ball`,
    });
  }
}

// ---- Restarts, goals, penalties ------------------------------------------

function setupRestart(state, restart) {
  state.phase = 'banner';
  state.banner = { title: restart.title, sub: restart.sub, t: 1.5 };
  state.pendingRestart = restart;
  const ball = state.ball;
  ball.owner = null; ball.dead = true;
  ball.x = restart.x; ball.y = restart.y; ball.z = 0;
  ball.vx = 0; ball.vy = 0; ball.vz = 0; ball.shotBy = null; ball.receiver = null;
  // Taker jogs to the ball, opponents retreat.
  const taker = restart.kind === 'goalkick'
    ? state.squads[restart.team][0]
    : nearestOutfield(state, restart.team, restart.x, restart.y);
  restart.taker = taker;
  taker.x = restart.x - state.attackDir[restart.team] * 16;
  taker.y = restart.y;
  taker.face = state.attackDir[restart.team] > 0 ? 0 : Math.PI;
  for (const p of state.squads[1 - restart.team]) {
    const d = dist(p.x, p.y, restart.x, restart.y);
    if (d < 84 && p.role !== 'GK') {
      const a = Math.atan2(p.y - restart.y, p.x - restart.x);
      p.x = restart.x + Math.cos(a) * 88;
      p.y = restart.y + Math.sin(a) * 88;
      keepOnPitch(p);
    }
  }
  if (restart.team === state.playerTeam && taker.role !== 'GK') state.controlled = taker;
  sfx.whistle(1);
}

function finishRestart(state) {
  const restart = state.pendingRestart;
  state.pendingRestart = null;
  state.banner = null;
  state.phase = 'play';
  state.ball.dead = false;
  state.ball.owner = restart.taker;
  state.ball.lastTouch = restart.team;
  if (restart.kind === 'goalkick' && restart.team !== state.playerTeam) {
    // Their keeper launches it upfield.
    const target = state.squads[restart.team][7];
    executePass(state, restart.taker, target, true);
  }
}

function setupPenalty(state, team, taker) {
  const gx = goalX(state, team);
  const dir = state.attackDir[team];
  state.phase = 'penalty';
  state.penalty = { team, taker, t: 0, struck: false, aimY: PITCH.cy };
  state.banner = { title: 'PENALTY', sub: team === state.playerTeam
    ? 'Aim with mouse or W/S, then press L to strike'
    : 'Guess the dive: press A or D as he strikes', t: 2.2 };
  for (const squad of state.squads) {
    for (const p of squad) {
      if (p === taker || p.role === 'GK') continue;
      p.x = gx - dir * (PITCH.boxW + 46);
      p.y = PITCH.cy + (p.index - 3.5) * 44;
    }
  }
  taker.x = gx - dir * (PITCH.spot + 26);
  taker.y = PITCH.cy;
  taker.face = dir > 0 ? 0 : Math.PI;
  const gk = state.squads[1 - team][0];
  gk.x = gx - dir * 8; gk.y = PITCH.cy; gk.dive = 0;
  state.ball = makeBall();
  state.ball.dead = true;
  state.ball.x = gx - dir * PITCH.spot;
  state.ball.y = PITCH.cy;
  if (team === state.playerTeam) state.controlled = taker;
}

export function strikePenalty(state, aimY) {
  const pen = state.penalty;
  if (!pen || pen.struck) return;
  pen.struck = true;
  state.banner = null;
  state.phase = 'play';
  state.ball.dead = false;
  const gx = goalX(state, pen.team);
  const angle = Math.atan2(aimY - state.ball.y, gx - state.ball.x);
  state.ball.owner = pen.taker;
  executeShot(state, pen.taker, angle, 0.72);
  state.penalty = null;
  say(state, `${pen.taker.name} steps up...`);
}

function onGoal(state, defendingSide) {
  const defendingTeam = state.attackDir[0] > 0
    ? (defendingSide === 'right' ? 1 : 0)
    : (defendingSide === 'right' ? 0 : 1);
  const scoringTeam = 1 - defendingTeam;
  state.score[scoringTeam]++;
  state.stats[scoringTeam].onTarget++;
  const scorer = state.ball.shotBy && state.ball.shotBy.team === scoringTeam
    ? state.ball.shotBy
    : state.squads[scoringTeam][7];
  state.lastScorer = scorer;
  state.scorers.push({ team: scoringTeam, name: scorer.name, minute: Math.max(1, Math.floor(gameClock(state).minutes)) });
  state.phase = 'goal';
  state.banner = {
    title: 'GOAL!',
    sub: `${scorer.name} scores for ${TEAMS[scoringTeam].name} — ${TEAMS[0].short} ${state.score[0]}-${state.score[1]} ${TEAMS[1].short}`,
    t: 3.0,
  };
  state.ball.dead = true;
  for (const p of state.squads[scoringTeam]) p.celebrate = 2.6;
  spawnConfetti(state, scoringTeam);
  say(state, `GOAL! ${scorer.name} finds the net! ${TEAMS[0].short} ${state.score[0]}-${state.score[1]} ${TEAMS[1].short}.`);
  sfx.goal();
  sfx.whistle(1);
}

function spawnConfetti(state, team) {
  const colours = [TEAMS[team].kit.shirt, TEAMS[team].kit.trim, '#ffffff', '#ffd94d'];
  for (let i = 0; i < 130; i++) {
    state.confetti.push({
      x: PITCH.cx + (rng(state) - 0.5) * 760,
      y: PITCH.top - 20 - rng(state) * 60,
      vx: (rng(state) - 0.5) * 60,
      vy: 60 + rng(state) * 130,
      size: 4 + rng(state) * 6,
      colour: colours[i % colours.length],
      rot: rng(state) * Math.PI,
      life: 3.4,
    });
  }
}

function onBallOut(state, event) {
  const ball = state.ball;
  const last = ball.lastTouch ?? 0;
  if (event.type === 'touch') {
    const team = 1 - last;
    const x = clamp(ball.x, PITCH.left + 26, PITCH.right - 26);
    const y = event.side === 'top' ? PITCH.top + 8 : PITCH.bottom - 8;
    say(state, `Throw-in to ${TEAMS[team].short}.`);
    setupRestart(state, { kind: 'throw', team, x, y, title: 'THROW-IN', sub: `${TEAMS[team].name} ball` });
    return;
  }
  // Behind a goal line: corner or goal kick.
  const defendingTeam = state.attackDir[0] > 0
    ? (event.side === 'right' ? 1 : 0)
    : (event.side === 'right' ? 0 : 1);
  const gx = event.side === 'right' ? PITCH.right : PITCH.left;
  if (last === defendingTeam) {
    const team = 1 - defendingTeam;
    state.stats[team].corners++;
    const cy = ball.y < PITCH.cy ? PITCH.top + 10 : PITCH.bottom - 10;
    say(state, `Corner to ${TEAMS[team].short}! The big men come up.`);
    crowdSwell(0.07, 1.8);
    setupRestart(state, {
      kind: 'corner', team, x: gx + (event.side === 'right' ? -12 : 12), y: cy,
      title: 'CORNER', sub: `${TEAMS[team].name} to swing it in`,
    });
  } else {
    if (event.type === 'overbar') {
      say(state, 'Over the bar! The crowd behind the goal ducks.');
      sfx.groan();
    } else say(state, `Goal kick to ${TEAMS[defendingTeam].short}.`);
    const dir = state.attackDir[defendingTeam];
    setupRestart(state, {
      kind: 'goalkick', team: defendingTeam,
      x: gx + dir * PITCH.sixW, y: PITCH.cy,
      title: 'GOAL KICK', sub: `${TEAMS[defendingTeam].name} ball`,
    });
  }
}

// ---- Per-frame update ------------------------------------------------------

export function updateMatch(state, dt, input) {
  state.time += dt;
  if (state.flash) { state.flash.t -= dt; if (state.flash.t <= 0) state.flash = null; }
  updateConfetti(state, dt);
  if (state.phase === 'paused' || state.phase === 'fulltime' || state.phase === 'menu') return;

  if (state.phase === 'banner') {
    state.banner.t -= dt;
    idlePlayers(state, dt);
    if (state.banner.t <= 0) finishRestart(state);
    return;
  }
  if (state.phase === 'goal') {
    state.banner.t -= dt;
    idlePlayers(state, dt);
    if (state.banner.t <= 0) {
      state.banner = null;
      if (!checkClock(state)) {
        const conceding = state.lastScorer ? 1 - state.lastScorer.team : 0;
        resetPositions(state, conceding);
        state.phase = 'play';
        state.flash = { title: 'KICK-OFF', sub: `${TEAMS[conceding].name} restart`, t: 1.2 };
        sfx.whistle(1);
      }
    }
    return;
  }
  if (state.phase === 'halftime') {
    state.banner.t -= dt;
    idlePlayers(state, dt);
    if (state.banner.t <= 0) {
      state.banner = null;
      state.phase = 'play';
      sfx.whistle(1);
    }
    return;
  }
  if (state.phase === 'penalty') {
    updatePenalty(state, dt, input);
    return;
  }

  // Live play.
  state.elapsed += dt;
  if (state.ball.owner) state.possession[state.ball.owner.team] += dt;
  moveControlled(state, dt, input);
  planIntents(state, dt);
  const decision = carrierDecision(state, dt);
  if (decision) {
    if (decision.type === 'pass') executePass(state, decision.player, decision.target, decision.through);
    if (decision.type === 'shoot') {
      executeShot(state, decision.player, decision.angle, decision.power);
      say(state, `${decision.player.name} shoots!`);
    }
  }
  integratePlayers(state, dt);
  updateBall(state, dt);
  for (const squad of state.squads) for (const p of squad) {
    if (p.cooldown > 0) p.cooldown = Math.max(0, p.cooldown - dt);
    p.stumble = Math.max(0, p.stumble - dt);
    p.slide = Math.max(0, p.slide - dt);
    p.dive = Math.max(0, p.dive - dt);
    p.celebrate = Math.max(0, p.celebrate - dt);
    p.stamina = clamp(p.stamina + dt * 0.045, 0.25, 1);
  }
  checkClock(state);
}

function updatePenalty(state, dt, input) {
  const pen = state.penalty;
  pen.t += dt;
  if (state.banner) state.banner.t -= dt;
  idlePlayers(state, dt);
  const gk = state.squads[1 - pen.team][0];
  gk.y = PITCH.cy + Math.sin(state.time * 3.2) * 12; // keeper bounces on his line
  if (pen.team !== state.playerTeam && pen.t > 2.4) {
    // AI taker strikes; the human keeper's dive key decides the save.
    const aimSide = rng(state) < 0.5 ? -1 : 1;
    const aimY = PITCH.cy + aimSide * (26 + rng(state) * 22);
    const dive = input.diveDir || 0;
    strikePenalty(state, aimY);
    if (dive === aimSide) {
      gk.dive = 0.7; gk.diveDir = dive;
      state.ball.vx *= 0.25;
      state.ball.vy = dive * 330;
      state.ball.shotBy = null;
      say(state, 'SAVED! You read it all the way!');
      sfx.save();
    }
  }
}

function checkClock(state) {
  const halfLength = state.length.seconds / 2;
  if (state.half === 1 && state.elapsed >= halfLength) {
    state.half = 2;
    state.attackDir = [-state.attackDir[0], -state.attackDir[1]];
    resetPositions(state, 1 - state.playerTeam);
    state.phase = 'halftime';
    state.banner = {
      title: 'HALF TIME',
      sub: `${TEAMS[0].short} ${state.score[0]}-${state.score[1]} ${TEAMS[1].short} · teams switch ends`,
      t: 3.2,
    };
    say(state, `Half time: ${TEAMS[0].short} ${state.score[0]}-${state.score[1]} ${TEAMS[1].short}.`);
    sfx.whistle(2);
    return true;
  }
  if (state.half === 2 && state.elapsed >= state.length.seconds) {
    state.phase = 'fulltime';
    state.banner = null;
    const winner = state.score[0] === state.score[1] ? null : (state.score[0] > state.score[1] ? 0 : 1);
    say(state, winner === null
      ? 'Full time — honours even in the derby.'
      : `Full time — ${TEAMS[winner].name} take the derby!`);
    sfx.whistle(3);
    crowdSwell(0.22, 4);
    return true;
  }
  return false;
}

function moveControlled(state, dt, input) {
  const me = state.controlled;
  if (!me) return;
  let ax = input.axisX, ay = input.axisY;
  if ((ax === 0 && ay === 0) && state.moveTarget) {
    const d = dist(me.x, me.y, state.moveTarget.x, state.moveTarget.y);
    if (d < 14) state.moveTarget = null;
    else { ax = (state.moveTarget.x - me.x) / d; ay = (state.moveTarget.y - me.y) / d; }
  } else if (ax !== 0 || ay !== 0) state.moveTarget = null;
  const len = Math.hypot(ax, ay) || 1;
  const sprinting = input.sprint && me.stamina > 0.28 && (ax !== 0 || ay !== 0);
  if (sprinting) me.stamina = clamp(me.stamina - dt * 0.16, 0.2, 1);
  const carrier = state.ball.owner === me;
  const top = (sprinting ? 252 : 182) * me.home.pace * (carrier && sprinting ? 0.94 : 1);
  const accel = me.stumble > 0 ? 0 : 1500;
  me.vx += (ax / len) * accel * dt;
  me.vy += (ay / len) * accel * dt;
  const speed = Math.hypot(me.vx, me.vy);
  const cap = (ax === 0 && ay === 0) ? speed * Math.exp(-9 * dt) : top;
  if (speed > cap && speed > 0) { me.vx *= cap / speed; me.vy *= cap / speed; }
  if (ax !== 0 || ay !== 0) me.face = Math.atan2(ay, ax);
  else if (!carrier) me.face = Math.atan2(state.ball.y - me.y, state.ball.x - me.x);
  me.sprinting = sprinting;
}

function integratePlayers(state, dt) {
  for (const squad of state.squads) {
    for (const p of squad) {
      if (p === state.controlled && state.phase === 'play') {
        p.x += p.vx * dt; p.y += p.vy * dt;
        keepOnPitch(p);
        continue;
      }
      if (p.stumble > 0 || p.celebrate > 0) {
        p.vx *= Math.exp(-6 * dt); p.vy *= Math.exp(-6 * dt);
      } else {
        const wantX = p.intentX * p.intentSpeed;
        const wantY = p.intentY * p.intentSpeed;
        const blend = 1 - Math.exp(-5.5 * dt);
        p.vx += (wantX - p.vx) * blend;
        p.vy += (wantY - p.vy) * blend;
      }
      p.x += p.vx * dt; p.y += p.vy * dt;
      keepOnPitch(p);
      const speed = Math.hypot(p.vx, p.vy);
      if (speed > 24) p.face = Math.atan2(p.vy, p.vx);
      else if (state.ball.owner !== p) p.face = Math.atan2(state.ball.y - p.y, state.ball.x - p.x);
      p.sprinting = speed > 215;
    }
  }
  // Soft separation so players do not stack into one blob.
  const all = [...state.squads[0], ...state.squads[1]];
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j];
      const d = dist(a.x, a.y, b.x, b.y);
      if (d > 0.01 && d < 24) {
        const push = (24 - d) / 2;
        const nx = (b.x - a.x) / d, ny = (b.y - a.y) / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
      }
    }
  }
}

function idlePlayers(state, dt) {
  for (const squad of state.squads) {
    for (const p of squad) {
      p.vx *= Math.exp(-5 * dt); p.vy *= Math.exp(-5 * dt);
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.celebrate = Math.max(0, p.celebrate - dt);
    }
  }
}

function updateConfetti(state, dt) {
  for (const c of state.confetti) {
    c.life -= dt;
    c.x += c.vx * dt + Math.sin(state.time * 4 + c.rot) * 22 * dt;
    c.y += c.vy * dt;
    c.rot += dt * 3;
  }
  state.confetti = state.confetti.filter((c) => c.life > 0 && c.y < 730);
}

function updateBall(state, dt) {
  const ball = state.ball;
  if (ball.owner) {
    const spot = dribbleSpot(ball.owner, ball.owner.sprinting);
    ball.x += (spot.x - ball.x) * Math.min(1, dt * 18);
    ball.y += (spot.y - ball.y) * Math.min(1, dt * 18);
    ball.z = Math.max(0, ball.z - dt * 160);
    ball.spin += Math.hypot(ball.owner.vx, ball.owner.vy) * dt * 0.045;
    aiTackleCheck(state, dt);
    return;
  }
  const events = stepBall(ball, dt);
  for (const event of events) {
    if (event.type === 'post') { say(state, 'Off the post! So close.'); sfx.post(); }
    if (event.type === 'goal') { onGoal(state, event.defendingTeamSide); return; }
    if (event.type === 'behind' || event.type === 'overbar' || event.type === 'touch') {
      onBallOut(state, event);
      return;
    }
  }
  looseBallPickups(state, dt);
}

function aiTackleCheck(state, dt) {
  const carrier = state.ball.owner;
  if (!carrier || carrier.team !== state.playerTeam) return;
  for (const p of state.squads[1 - carrier.team]) {
    if (p.role === 'GK' || p.cooldown > 0) continue;
    const d = dist(p.x, p.y, carrier.x, carrier.y);
    if (d > 34) continue;
    p.cooldown = 1.15;
    const press = state.difficulty.aiPress;
    const shield = carrier.sprinting ? 0.16 : 0;
    if (rng(state) < 0.34 * press - shield) {
      state.ball.owner = p;
      state.ball.lastTouch = p.team;
      carrier.stumble = 0.45;
      say(state, `${p.name} nicks it off ${carrier.name}!`);
      sfx.tackle();
    } else {
      p.stumble = 0.55;
      say(state, `${carrier.name} shrugs off ${p.name}.`);
    }
    return;
  }
}

function looseBallPickups(state, dt) {
  const ball = state.ball;
  const speed = Math.hypot(ball.vx, ball.vy);
  // Goalkeepers first: shots on target meet gloves.
  for (const team of [0, 1]) {
    const gk = state.squads[team][0];
    const gx = ownGoalX(state, team);
    const headingIn = Math.sign(ball.vx) === Math.sign(gx - ball.x) && Math.abs(ball.x - gx) < 190;
    const reach = team === state.playerTeam ? 48 : state.difficulty.gkReach;
    if (headingIn && ball.z < 40 && dist(gk.x, gk.y, ball.x, ball.y) < reach && speed > 200) {
      gk.dive = 0.7;
      gk.diveDir = Math.sign(ball.y - gk.y) || 1;
      state.stats[1 - team].onTarget++;
      if (speed < 540 && rng(state) < 0.72) {
        ball.owner = gk; ball.vx = 0; ball.vy = 0; ball.z = 0;
        ball.lastTouch = team; ball.shotBy = null; ball.receiver = null;
        say(state, `Held by ${gk.name}!`);
        sfx.save();
        gk.cooldown = -0.9; // negative cooldown = distribution timer
      } else {
        const away = state.attackDir[team];
        ball.vx = away * (190 + rng(state) * 120);
        ball.vy = (ball.y < PITCH.cy ? -1 : 1) * (170 + rng(state) * 130);
        ball.vz = 130; ball.shotBy = null; ball.lastTouch = team;
        say(state, `Parried away by ${gk.name}!`);
        sfx.save();
      }
      return;
    }
    // Keeper collects a slow loose ball near his box.
    if (ball.z < 14 && speed < 240 && Math.abs(ball.x - gx) < 150 &&
        dist(gk.x, gk.y, ball.x, ball.y) < 26) {
      ball.owner = gk; ball.vx = 0; ball.vy = 0; ball.z = 0;
      ball.lastTouch = team; ball.receiver = null;
      gk.cooldown = -0.9;
      return;
    }
  }
  // Outfield control / interception / block.
  let best = null, bestD = 1e9;
  for (const squad of state.squads) {
    for (const p of squad) {
      if (p.role === 'GK' || p.stumble > 0.4) continue;
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d < bestD) { bestD = d; best = p; }
    }
  }
  if (!best || bestD > 19 || ball.z > 26) return;
  if (speed > 470) {
    // A block: the ball ricochets off shins.
    ball.vx = -ball.vx * 0.34 + (rng(state) - 0.5) * 160;
    ball.vy = -ball.vy * 0.34 + (rng(state) - 0.5) * 220;
    ball.vz = 90;
    ball.lastTouch = best.team;
    ball.shotBy = null;
    say(state, `Blocked by ${best.name}!`);
    sfx.tackle();
    return;
  }
  const isReceiver = ball.receiver === best;
  const controlChance = isReceiver ? 0.97 : speed > 330 ? 0.55 : 0.9;
  if (rng(state) > controlChance) {
    ball.vx *= 0.45; ball.vy *= 0.45;
    ball.lastTouch = best.team;
    return;
  }
  ball.owner = best;
  ball.vx = 0; ball.vy = 0; ball.z = 0;
  ball.lastTouch = best.team;
  const wasPass = !!ball.receiver;
  ball.receiver = null;
  ball.shotBy = null;
  if (best.team === state.playerTeam) {
    state.controlled = best;
    if (!wasPass) say(state, `${best.name} collects it.`);
  } else if (wasPass) {
    say(state, `Intercepted by ${best.name}!`);
    crowdSwell(0.05, 1.2);
  }
}

// Keeper distribution runs on the negative-cooldown timer.
export function keeperDistribution(state, dt) {
  for (const team of [0, 1]) {
    const gk = state.squads[team][0];
    if (state.ball.owner === gk && gk.cooldown < 0) {
      gk.cooldown += dt;
      if (gk.cooldown >= 0) {
        const target = state.squads[team][rng(state) < 0.5 ? 5 : 7];
        executePass(state, gk, target, true);
        say(state, `${gk.name} launches it long.`);
      }
    }
  }
}
