# PRISM DEFENDER — colour is the weapon

[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/xenopatijaya/best-arcade-game-20261201-v1/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/xenopatijaya/best-arcade-game-20261201-v1/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

Entry for [make.fun — "Make the best arcade game"](https://make.fun/bounty/best-arcade-game-20261201-2000) (`best-arcade-game-20261201-2000`, $100, top 50 paid).

## What it is

**PRISM DEFENDER** is a twin-stick arena shooter where colour is the weapon.
You pilot a lone prism ship defending a drifting star-core. Every enemy
arrives wrapped in a coloured shield — **CYAN**, **MAGENTA** or **AMBER** —
shown as a bright rotating ring. Your cannon fires one prism colour at a
time: matching colour shreds the shield and builds your combo multiplier,
the wrong colour sparks harmlessly off. The one rule is learned in ten
seconds; surviving wave 12 with a x8 chain running is the mastery.

- **Five enemy kinds + a boss** — Dart (fast chaser), Weaver (sine-strafing
  shooter), Tank (slow, radial bursts), Splitter (bursts into three minis),
  Carrier (launches Darts), and a DREADNOUGHT every 5th wave whose shield
  rotates colour mid-fight while it fires radial rings and aimed spreads.
- **Escalating waves** — formation spawns (V, ring around you, streams),
  a growing spawn budget, wave-clear bonuses, difficulty tuned gentle on
  wave 1 and intense-but-fair from wave 10.
- **Scoring that pays for risk** — kills score × combo multiplier (x1–x8,
  built by chained matching kills, decaying in 4 seconds, reset when hit).
  Score popups, an extra life every 25,000, and a best score kept between
  visits.
- **Power-ups** — Spread shot, Rapid fire, Shield ring, Bomb +1 and 1UP
  drop from kills, magnetise toward you, and show their timers on the HUD.
- **Feel** — dash with invincibility frames and afterimages, screen-clearing
  bombs, engine trails, shield-shatter sparks, explosion shockwaves, screen
  shake, hitstop and slow-motion on death and boss kills, a parallax
  starfield with nebulae, and WebAudio synth sound (no audio files): lasers,
  combo-pitched shield pings, dull wrong-colour thunks, explosions, a bass
  pulse under play.

## How to run

```sh
node serve.ts        # serves game/ on http://localhost:8080
```

Open http://localhost:8080 in a desktop browser. No build step, no network:
the game is plain static files (`game/index.html` + ES modules, canvas 2D).

## Controls

- **WASD / arrow keys** — move. **Mouse** — aim. **Hold click or Space** — fire.
- **1 / 2 / 3**, **Q / E**, **mouse wheel**, **right-click** — switch prism colour.
- **Shift** — dash (invincible mid-dash, damages what you dash through).
- **B / X** — bomb (clears bullets, kills regular enemies, wounds the boss).
- **P / Esc** — pause. **M** — mute. **Enter / click** — start and retry.

## Scoring and waves

| Enemy | Points | Behaviour |
| --- | --- | --- |
| Dart | 100 | Fast straight chaser |
| Mini | 50 | Splitter fragment, faster |
| Weaver | 150 | Sine-strafes and fires aimed shots |
| Splitter | 200 | Splits into 3 minis on death |
| Carrier | 300 | Holds range, launches Darts |
| Tank | 400 | Slow, 6 shield hits, radial bursts |
| Dreadnought | 5,000 | Wave 5/10/15… rotating shield, three attack patterns |

Points are multiplied by the combo (x1–x8). A matching kill raises the
chain and refreshes its 4-second window; taking a hit resets it. Wave-clear
bonus is 250 + 150 × wave. The HUD shows the score top-centre, lives as ship
icons top-left, the wave top-right, the combo bar under the score, bombs and
dash readiness bottom-left, the prism selector bottom-centre, power-up
timers bottom-right, and the dreadnought's health bar when it is up.

## Source layout

| File | Job |
| --- | --- |
| `game/index.html` | Canvas page, no external references |
| `game/src/config.js` | Tuning tables: prism colours, enemies, waves, scoring, power-ups |
| `game/src/random.js` | Seeded RNG (mulberry32) so runs and screenshots replay |
| `game/src/input.js` | Keyboard + mouse as one polled state with edge-triggered actions |
| `game/src/audio.js` | WebAudio synth: effects and the bass-pulse music loop |
| `game/src/world.js` | Simulation: ship, cannon, enemies, wave director, colour combat, combo, power-ups |
| `game/src/render.js` | All canvas drawing: starfield, ships, shield rings, HUD, banners, screens |
| `game/src/shots.js` | Deterministic screenshot staging from the real simulation |
| `game/src/main.js` | Fixed-step loop, screen state machine, best-score storage |
| `main.ts` | Hands the entry in: copies game/ + screenshots/ to /output, writes dossier.json |
| `serve.ts` | Tiny static server for local play |

## License

MIT — see `LICENSE`.
