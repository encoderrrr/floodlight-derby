# floodlight-derby

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/encoderrrr/floodlight-derby/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/encoderrrr/floodlight-derby/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Entry for the [make.fun "Make the best soccer game" bounty](https://make.fun/bounty/best-soccer-game-20261207-1600).

## The game

**Floodlight Derby — Emberwick Rovers v Frostmere Athletic.** One town,
two colours: the kiln town's crimson and gold against the lake port's ice
blue. Pick your colours, pick a difficulty and a match length, and play a
complete eight-a-side derby under the lights — two halves, ends switching
at half time, a running clock, and a full-time card with possession,
shots, passes, corners, fouls and the scorers.

Everything is original and drawn in code: striped pitch with boxes, arcs
and corner flags, both goals with nets, a bouncing crowd behind club
banners and advertising boards, kit-clad players with squad numbers,
running legs, keeper dives and goal celebrations with confetti. The
sound is synthesized WebAudio — crowd wash that swells at a goal, the
referee's whistle, boot thumps and the clang of the post.

On the pitch:

- **Shape a move**: pass to feet, slide a through ball into space, sprint
  past your man (stamina matters), and hold the shot to charge it — past
  the white marker it sails over the bar
- **Defend properly**: switch player, jockey, tackle, or risk the slide
  tackle — from behind it can mean a free kick, a yellow card, or a
  penalty you must strike or save yourself
- **A living opponent**: they press in pairs, cover, dribble away from
  pressure, pass when closed down and shoot when they see the whites of
  the goal; both keepers track the ball, rush loose balls, catch, parry
  and launch it long
- **The full rulebook surface**: throw-ins, corners, goal kicks, free
  kicks, penalties, posts that bounce, shots that rise and dip, blocks,
  interceptions, and a commentary ticker that calls it all

## Controls

| Input | Action |
| --- | --- |
| WASD / arrows | Move the highlighted player |
| Shift | Sprint (drains stamina) |
| J | Pass to the best-placed team-mate / tackle when defending |
| K | Through ball / slide tackle when defending |
| Hold L, release | Charged shot toward the mouse |
| Space / Q | Switch player |
| Mouse | Aim passes and shots |
| Click a team-mate | Pass straight to him (right-click: through ball) |
| Click the pitch | Run to that spot |
| P / Esc | Pause |
| M | Sound on/off |
| R | Restart the match |

## Running it

Serve `game/` with any static HTTP server and open `index.html` in a
desktop browser. The game is plain static files — canvas art and
synthesized WebAudio, no external assets and no network requests.

`main.ts` (Node 22, standard library only) is the make.fun hand-in: it
copies `game/` and `screenshots/` to the output directory and writes
`dossier.json` with the kit library in `vendor/makefun-game.ts`.
