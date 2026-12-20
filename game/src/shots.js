// Deterministic screenshot scenes (?shot=cover|rings|landing|title).
// Each pose is a real flight state rendered by the normal scene + HUD code
// at a fixed clock, so the cover shows exactly what a pilot sees: chase
// view, aircraft big in frame, ring and runway ahead, instruments lit.

import { newFlightState } from './physics.js';
import { MISSIONS, MissionRun } from './missions.js';
import { WORLD } from './world.js';

export function shotScene(name) {
  if (name === 'cover') {
    // South of the strip at dawn, gold ring ahead beyond the runway,
    // Mount Ember smoking on the right shoulder.
    const s = newFlightState({ x: -440, z: -1210, y: 152, heading: 0.27, speed: 56, throttle: 0.72, fuel: 88 });
    s.bank = -0.16; s.pitch = 0.03; s.vy = 2.4; s.gear = false; s.flaps = false;
    s.hull = 96; s.gLoad = 1.1;
    const run = new MissionRun(MISSIONS[0]);
    run.time = 74; run.score = 0;
    run.say('Ring 1 ahead — thread the gold ring', 999);
    return { state: s, run, mode: 'chase', screen: 'flying', time: 12.4 };
  }
  if (name === 'rings') {
    // High on the crater leg: three rings banked, banking toward the next.
    const s = newFlightState({ x: 210, z: 1010, y: 452, heading: 0.94, speed: 61, throttle: 0.85, fuel: 64 });
    s.bank = 0.42; s.pitch = 0.06; s.vy = 3.8; s.gear = false;
    s.hull = 100; s.gLoad = 1.35;
    const run = new MissionRun(MISSIONS[0]);
    run.time = 188; run.score = 1050; run.ringIndex = 5;
    run.say('Dead centre! +300', 999);
    return { state: s, run, mode: 'chase', screen: 'flying', time: 31.7 };
  }
  if (name === 'landing') {
    // Final approach to Ember Strip: gear down, flaps out, PAPI in sight.
    const R = WORLD.runway;
    const back = 215;
    const s = newFlightState({
      x: R.x - Math.sin(R.heading) * (R.length / 2 + back) - Math.cos(R.heading) * 130,
      z: R.z - Math.cos(R.heading) * (R.length / 2 + back) + Math.sin(R.heading) * 130,
      y: R.elevation + 38, heading: R.heading + 0.15, speed: 35, throttle: 0.34, fuel: 17,
    });
    s.bank = 0.18; s.pitch = -0.05; s.vy = -3.1; s.gear = true; s.flaps = true;
    s.hull = 92; s.gLoad = 1.0;
    const run = new MissionRun(MISSIONS[2]);
    run.time = 264; run.score = 0;
    run.say('Gear down, flaps out — grease it on', 999);
    return { state: s, run, mode: 'chase', screen: 'flying', time: 47.2 };
  }
  // title: the Kitehawk circling the bay behind the menu.
  const s = newFlightState({ x: -1250, z: -1150, y: 330, heading: 1.05, speed: 58, throttle: 0.68, fuel: 82 });
  s.bank = 0.30; s.pitch = 0.02; s.vy = 1.2; s.gear = false; s.hull = 100; s.gLoad = 1.2;
  return { state: s, run: null, mode: 'chase', screen: 'title', time: 8.9 };
}
