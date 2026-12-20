// Flight model: throttle, bank, pitch and rudder in; a state that stalls,
// burns fuel, bends on hard arrivals and rolls on the strip. Arcade-honest:
// every control answers at every speed, but speed is life.

import { PLANE, clamp, lerp, wrapAngle } from './config.js';
import { terrainHeight, groundAt, runwayFrame, WORLD } from './world.js';

export function newFlightState(start) {
  return {
    x: start.x, y: start.y, z: start.z,
    heading: start.heading, pitch: 0, bank: 0,
    speed: start.speed, throttle: start.throttle ?? 0.55,
    vy: 0, fuel: start.fuel ?? PLANE.fuelCapacity, hull: PLANE.hullMax,
    flaps: false, gear: start.gear ?? false, brake: false,
    onGround: start.onGround ?? false, stalled: false, crashed: false,
    propAngle: 0, shake: 0, gLoad: 1, touchdown: null, splash: 0,
  };
}

export function stallSpeedNow(s) {
  const base = s.flaps ? PLANE.stallSpeedFlaps : PLANE.stallSpeed;
  return base * Math.sqrt(1 / Math.max(0.35, Math.cos(s.bank))); // bank raises the stall
}

// ctl: { throttleDelta, pitchInput, bankInput, rudder, brake } each -1..1ish.
// Returns events: 'stall-start' | 'touchdown' | 'crash' | 'splash' | 'fuel-empty'
export function stepFlight(s, ctl, dt) {
  const events = [];
  if (s.crashed) { s.propAngle += dt * 2; return events; }

  s.throttle = clamp(s.throttle + ctl.throttleDelta * dt * 0.55, 0, 1);
  s.brake = ctl.brake;

  // --- attitude -----------------------------------------------------------
  const authority = clamp(s.speed / 38, 0.25, 1.15); // controls bite with airflow
  const bankTarget = ctl.bankInput * PLANE.maxBank;
  s.bank = lerp(s.bank, bankTarget, 1 - Math.exp(-dt * 3.2 * authority));
  let pitchTarget = ctl.pitchInput * PLANE.maxPitch;
  const stallSpeed = stallSpeedNow(s);
  const wasStalled = s.stalled;
  s.stalled = !s.onGround && s.speed < stallSpeed;
  if (s.stalled) {
    pitchTarget = -0.38;                       // nose drops whether you like it or not
    s.shake = Math.min(1, s.shake + dt * 3);
    if (!wasStalled) events.push('stall-start');
  } else {
    s.shake = Math.max(0, s.shake - dt * 2.4);
  }
  s.pitch = lerp(s.pitch, pitchTarget, 1 - Math.exp(-dt * 2.6 * authority));
  s.gLoad = 1 / Math.max(0.4, Math.cos(s.bank)) + Math.max(0, ctl.pitchInput) * 0.7;

  // Coordinated turn from bank, plus a whisper of rudder yaw.
  const turnRate = (9.81 * Math.tan(s.bank)) / Math.max(18, s.speed) + ctl.rudder * 0.16 * authority;
  if (!s.onGround) s.heading = wrapAngle(s.heading + turnRate * dt);
  else s.heading = wrapAngle(s.heading + ctl.rudder * 0.35 * dt * clamp(s.speed / 20, 0, 1));

  // --- speed: thrust, drag, gravity along the flight path -----------------
  const engine = s.fuel > 0 ? s.throttle : 0;
  const drag = 0.0016 * s.speed * s.speed
    + (s.flaps ? 1.15 : 0) + (s.gear ? 0.55 : 0) + (s.brake ? 3.4 : 0)
    + Math.abs(s.bank) * 0.55;
  const accel = engine * 9.5 - drag - 9.81 * Math.sin(s.pitch) * 0.92;
  s.speed = clamp(s.speed + accel * dt, 0, PLANE.maxSpeed + 14);

  // Fuel: full throttle is thirsty, idle sips.
  if (s.fuel > 0) {
    s.fuel = Math.max(0, s.fuel - lerp(PLANE.fuelBurnIdle, PLANE.fuelBurnFull, s.throttle) * dt);
    if (s.fuel === 0) events.push('fuel-empty');
  }

  // --- motion -------------------------------------------------------------
  const ground = groundAt(s.x, s.z);
  if (s.onGround) {
    s.vy = 0;
    s.y = ground + 2.2;
    if (s.brake) s.speed = Math.max(0, s.speed - 9 * dt);
    // Rolling resistance off the strip is brutal.
    const rf = runwayFrame(s.x, s.z);
    const onStrip = rf.lateral < WORLD.runway.width / 2 + 6 && rf.along > -0.05 && rf.along < 1.05;
    if (!onStrip) s.speed = Math.max(0, s.speed - 6.5 * dt);
    if (s.speed > PLANE.rotateSpeed && ctl.pitchInput > 0.25 && !s.stalled) {
      s.onGround = false;
      s.vy = 3.2;
      events.push('liftoff');
    }
  } else {
    const liftFactor = clamp((s.speed - stallSpeed * 0.72) / (stallSpeed * 0.75), 0, 1);
    const targetVy = Math.sin(s.pitch) * s.speed * liftFactor
      - (1 - liftFactor) * 9                           // mushy sink when slow
      - Math.abs(s.bank) * 1.6;                        // steep turns bleed height
    s.vy = lerp(s.vy, targetVy, 1 - Math.exp(-dt * 2.1));
    s.y += s.vy * dt;
  }
  const horiz = Math.cos(s.pitch) * s.speed;
  s.x += Math.sin(s.heading) * horiz * dt;
  s.z += Math.cos(s.heading) * horiz * dt;
  s.propAngle = (s.propAngle + dt * (6 + engine * 46)) % (Math.PI * 2);
  s.splash = Math.max(0, s.splash - dt);

  // --- meeting the ground ---------------------------------------------------
  const floor = groundAt(s.x, s.z) + 2.2;
  if (!s.onGround && s.y <= floor && s.vy <= 0.5) {
    const rf = runwayFrame(s.x, s.z);
    const onStrip = rf.lateral < WORLD.runway.width / 2 + 4 && rf.along > -0.02 && rf.along < 1.02;
    const water = terrainHeight(s.x, s.z) < 1.2;
    const sink = -s.vy;
    s.touchdown = { sink, speed: s.speed, onStrip, water, bank: Math.abs(s.bank), gear: s.gear };
    if (water && s.speed > 16) {
      s.crashed = true; s.splash = 1.4; s.hull = Math.min(s.hull, 18);
      events.push('splash');
    } else if (sink > 7.5 || Math.abs(s.bank) > 0.62 || (!s.gear && sink > 3.4)) {
      s.crashed = true; s.hull = Math.max(0, s.hull - 65);
      events.push('crash');
    } else {
      // A landing. Gear-up scrapes and hard arrivals cost hull.
      const damage = !s.gear ? 22 : sink > 4.6 ? 16 : sink > 3.2 ? 6 : sink > 2.2 ? 2 : 0;
      s.hull = Math.max(0, s.hull - damage);
      s.onGround = true; s.y = floor; s.vy = 0;
      s.pitch = lerp(s.pitch, 0, 0.8); s.bank = lerp(s.bank, 0, 0.85);
      events.push('touchdown');
      if (s.hull <= 0) { s.crashed = true; events.push('crash'); }
    }
    if (s.crashed) { s.y = floor; s.speed *= 0.25; }
  }
  // Terrain strike while "flying" into a slope is a crash, not a landing.
  if (!s.onGround && !s.crashed && s.y < terrainHeight(s.x, s.z) + 1.2 && s.vy > -2) {
    s.crashed = true; s.hull = Math.max(0, s.hull - 70);
    s.y = groundAt(s.x, s.z) + 2.2; s.speed *= 0.2;
    events.push('crash');
  }
  return events;
}

// Touch-and-go service: stop or crawl on the strip to refuel and patch up.
export function serviceOnStrip(s, dt) {
  const rf = runwayFrame(s.x, s.z);
  const parked = s.onGround && rf.lateral < WORLD.runway.width / 2 + 10
    && rf.along > -0.05 && rf.along < 1.05 && s.speed < 6;
  if (!parked) return false;
  s.fuel = Math.min(PLANE.fuelCapacity, s.fuel + 14 * dt);
  s.hull = Math.min(PLANE.hullMax, s.hull + 9 * dt);
  return true;
}
