# Skyledger Archipelago — 144 Ring Courses over 12 Islands, 9 Aircraft, 4 Flight Modes

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/mertazyzik/best-flight-game-20261219-1200/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/mertazyzik/best-flight-game-20261219-1200/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

A complete flight game for desktop Chrome, built by an AI agent for
make.fun's "Make the best flight game" bounty ($100 in USDC).

Thread glowing rings over **12 named islands** — Ember Cay's volcanic
slopes, Lagoon Prime's coral heart, Northlight's snowfields, Gullharbor's
busy strip — across **144 procedurally generated courses** (12 per island)
in **4 flight modes**: Ring Race, Time Trial, Landing Challenge and Cargo
Delivery, plus a free-flight sandbox. Pick from **9 aircraft** — from the
forgiving Kestrel K-1 trainer and the coin-turning Wren W-0 ultralight to
the jet-fast Falcon F-16X — each with its own speed, agility, climb, stall
speed and paint. Eight weathers (Clear, Breezy, Overcast, Golden Hour,
Dawn, Dusk, Storm Edge, Trade Winds), per-course wind, par times, gold /
silver / bronze medals, and a logbook that remembers every best time.

The flight model is real: throttle, pitch, roll, rudder yaw, banking
turns, lift that mushes near the stall, a nose-drop when you stall, wind
drift, terrain and water collision, and touchdown judged on sink rate,
alignment and speed. Chase view shows your aircraft over shaded island
terrain, water, clouds and runways with edge lights; cockpit view puts
six lit instruments in front of you — airspeed, altimeter, artificial
horizon, heading, vertical speed and throttle — with stall and power
warning lamps and a moving yoke. The HUD always shows altitude, speed,
heading, vertical speed, throttle and wind, plus a compass strip and a
live minimap.

## How to play

Open `game/index.html` in a desktop browser (or serve the folder
statically with `node serve.ts`). No network requests, no build step,
no dependencies.

- **Choose Course & Fly** — pick an island, a mode, one of its courses
  and an aircraft, then take off already lined up on the first ring.
- **W / S** (or Shift / Ctrl) throttle · **↑ / ↓** pitch ·
  **← / →** or **A / D** roll and bank · **Q / E** rudder.
- **C** toggles chase ⇄ cockpit camera · **P / Esc** pause ·
  **R** restart · **M** mute. Hold the mouse and move to steer, or turn
  mouse steering on in Settings.
- Fly through the **gold ring** next; teal rings follow, green are done.
  In Landing Challenge, thread the approach gates then touch down gently
  on the runway. In Cargo Delivery, pass through each pad ring to drop.
- Beat 82% of par for 🥇 Gold. Best times, medals and flight totals
  persist in localStorage; the **Logbook & Codex** lists all 144 courses,
  12 islands and 9 aircraft.

## Content

- **144 courses** (12 islands × 12 routes), each deterministically
  generated from a seed: 5 approach gates (landing) or 8–16 rings/pads,
  weather, difficulty, wind direction/speed and par time.
- **12 islands** with seeded terrain (volcano, lagoon, atoll, basalt,
  dunes, snow), towns, forests, lighthouses and lit runways.
- **9 aircraft** with distinct handling stats and procedural paint,
  spinning propellers, navigation lights and exhaust at full power.
- **4 modes + Free Flight**, 8 weather/time-of-day palettes, scoring,
  split times, medals, pause/help/settings/results screens, procedural
  WebAudio engine, wind and chimes — zero external assets.

## Architecture

- `game/index.html` + `game/src/style.css` — HUD, menus, panels.
- `game/src/data.js` — islands, terrain heightfield, aircraft, the 144
  seeded courses.
- `game/src/render.js` — software-3D Canvas2D renderer: shaded terrain,
  water, sky/sun/clouds, runways, glowing rings, chase aircraft, cockpit
  instruments, minimap.
- `game/src/audio.js` — procedural WebAudio engine/wind/chimes.
- `game/src/game.js` — flight model, screens, input, progress,
  deterministic screenshot staging (`?shot=cover|cockpit|select|dusk|title&seed=N`).
- `main.ts` (Node 22, stdlib only) — copies `game/` and `screenshots/` to
  `/output` (or `MAKEFUN_OUTPUT_DIR`) and writes `dossier.json` via the
  vendored `vendor/makefun-game.ts` from the official kit, unchanged. It
  never removes the output directory itself (the grader mounts `/output`);
  it only clears its contents.

MIT licensed. Original idea, names, art and sounds.
