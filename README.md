# Ember Peak Rescue ✈️🌋

[![make.fun](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/kywi95/makefun-flight-game-entry-2/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/kywi95/makefun-flight-game-entry-2/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)

Entry for the make.fun bounty [Make the best flight game](https://make.fun/bounty/best-flight-game-20261220-1200).

Dawn patrol over **Sora Cay**, a volcanic island waking up under an apricot
sky. You fly the **Kitehawk KH-3 "Ember"**, a high-wing rescue monoplane in
ember orange and cream: chase or cockpit view over beaches, pine slopes, a
village with its windows still lit, a lighthouse sweeping the bay and Mount
Ember smoking on the horizon — instruments lit, target rings and the runway
ahead, altitude / speed / heading always on the HUD.

Three sorties with different goals:

1. **Dawn Ring Run** — thread 8 rescue rings round the island; dead-centre
   passes pay double, then land back at Ember Strip.
2. **Turtle Beach Drop** — carry a parachute crate to a stranded fishing
   crew; it drifts with your speed, so release low, slow and early.
3. **Fumes over Ember** — high over the crater on a quarter tank: glide
   home, manage your energy, and grease the landing for the big bonus.

Throttle and turn discipline matter: stall speed rises in a bank, flaps buy
lift at the cost of drag, gear must be down to land, full throttle drinks
fuel, and hard arrivals bend the hull. Stop on Ember Strip to refuel and
patch up.

## How to fly

- **W / S** or mouse wheel throttle · **↑ / ↓** stick (nose down / up) ·
  **← / →** bank to turn · **A / D** rudder · **hold mouse** and move to steer
- **Space** air brake · **F** flaps · **G** landing gear · **B** drop crate ·
  **C** chase/cockpit camera · **P** pause · **M** mute · **R** restart
- Fully offline: no network requests, no libraries, all art and sound are
  generated in code (canvas 2D perspective heightfield + WebAudio synth).

## Run it

```sh
node serve.ts          # then open http://localhost:8080
```

Screenshot scenes (real game state, deterministic): `?shot=cover`,
`?shot=rings`, `?shot=landing`, `?shot=title` — see `shots.json`.

## Layout

- `game/src/config.js` — palette, aircraft numbers, math helpers
- `game/src/world.js` — Sora Cay heightfield, runway, ring course, scenery
- `game/src/physics.js` — flight model: stall, fuel, hull, ground handling
- `game/src/missions.js` — the three sorties, objectives and scoring
- `game/src/input.js` — keyboard + mouse controls
- `game/src/audio.js` — synthesized engine, wind and jingles (WebAudio)
- `game/src/aircraft.js` — the Kitehawk, drawn in canvas paths
- `game/src/render.js` — perspective scene: sky, terrain, rings, clouds
- `game/src/hud.js` — heading/speed/altitude tapes, six-pack, minimap
- `game/src/screens.js` — title, briefing, pause, results
- `game/src/shots.js` — deterministic screenshot poses
- `game/src/main.js` — game loop and state machine
- `main.ts` — hand-in: copies `game/` + `screenshots/`, writes `dossier.json`
