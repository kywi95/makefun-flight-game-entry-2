// Three sorties over Sora Cay, each with a different goal and a different
// way to fail: thread the rings, drop the crate, or grease the landing
// on fumes. Missions own objectives and scoring; physics owns the flying.

import { ringCourse, dropTarget, runwayStart, runwayDir, WORLD } from './world.js';
import { clamp } from './config.js';

export const MISSIONS = [
  {
    id: 'rings',
    title: 'Mission 1 · Dawn Ring Run',
    brief: [
      'The volcano-watch crew strung eight rescue rings round the island',
      'at first light. Thread every ring in order — the gold one is next.',
      'Dead-centre passes pay double. Land back at Ember Strip to finish.',
    ],
    goal: 'Thread 8 rings, then land at Ember Strip',
    start: () => ({
      x: runwayStart.x + runwayDir.x * 60, z: runwayStart.z + runwayDir.z * 60,
      y: WORLD.runway.elevation + 2.2, heading: WORLD.runway.heading,
      speed: 0, throttle: 0, gear: true, onGround: true, fuel: 100,
    }),
  },
  {
    id: 'drop',
    title: 'Mission 2 · Turtle Beach Drop',
    brief: [
      'A fishing crew is stranded on Turtle Beach with no water.',
      'You are carrying one rescue crate under a parachute.',
      'Line up low over the painted target and press B to drop it —',
      'the crate drifts with your speed, so release early and slow.',
      'Then bring the Kitehawk home to Ember Strip.',
    ],
    goal: 'Drop the crate on the beach target, then land',
    start: () => ({
      x: -150, z: -420, y: 240, heading: 2.75, speed: 54, throttle: 0.62, fuel: 78,
    }),
  },
  {
    id: 'landing',
    title: 'Mission 3 · Fumes over Ember',
    brief: [
      'Dawn patrol ran long and the gauge is kissing empty.',
      'You are high over Mount Ember with a quarter tank.',
      'Glide home, manage your energy, and put her down gently',
      'on Ember Strip. The softer the touchdown, the bigger the score.',
    ],
    goal: 'Land gently at Ember Strip before the tank runs dry',
    start: () => ({
      x: 980, z: 1980, y: 780, heading: 3.62, speed: 56, throttle: 0.3, fuel: 26,
    }),
  },
];

export class MissionRun {
  constructor(mission) {
    this.mission = mission;
    this.time = 0;
    this.score = 0;
    this.ringIndex = 0;
    this.ringsHit = [];
    this.crate = mission.id === 'drop' ? { state: 'aboard', x: 0, y: 0, z: 0, vy: 0, vx: 0, vz: 0 } : null;
    this.dropScore = null;
    this.finished = false;
    this.failed = null;
    this.message = '';
    this.messageUntil = 0;
    this.bestSink = null;
  }

  say(text, seconds = 3.2) {
    this.message = text;
    this.messageUntil = this.time + seconds;
  }

  objective() {
    const id = this.mission.id;
    if (id === 'rings') {
      return this.ringIndex < ringCourse.length
        ? `Ring ${this.ringIndex + 1} of ${ringCourse.length} — fly through the gold ring`
        : 'All rings threaded — land at Ember Strip';
    }
    if (id === 'drop') {
      if (this.crate.state === 'aboard') return 'Drop the crate on the Turtle Beach target (B)';
      if (this.crate.state === 'falling') return 'Crate away — watch it drift…';
      return 'Crate delivered — land at Ember Strip';
    }
    return 'Glide home — land gently at Ember Strip';
  }

  // Where the guide arrow points: next ring, beach target, or the strip.
  targetPoint() {
    const id = this.mission.id;
    if (id === 'rings' && this.ringIndex < ringCourse.length) return ringCourse[this.ringIndex];
    if (id === 'drop' && this.crate.state === 'aboard') return { ...dropTarget, y: 8 };
    return { x: WORLD.runway.x, z: WORLD.runway.z, y: WORLD.runway.elevation };
  }

  update(s, dt, events) {
    if (this.finished) return;
    this.time += dt;
    const id = this.mission.id;

    if (id === 'rings' && this.ringIndex < ringCourse.length) {
      const ring = ringCourse[this.ringIndex];
      const d = Math.hypot(s.x - ring.x, s.y - ring.y, s.z - ring.z);
      if (d < ring.r) {
        const centred = d < ring.r * 0.38;
        const points = centred ? 300 : 150;
        this.score += points;
        this.ringsHit.push({ index: this.ringIndex, centred, points });
        this.ringIndex++;
        this.say(centred ? `Dead centre! +${points}` : `Ring threaded +${points}`);
        events.push(centred ? 'ring-centre' : 'ring');
        if (this.ringIndex === ringCourse.length) this.say('Course clear — bring her home to Ember Strip');
      }
    }

    if (id === 'drop') {
      const c = this.crate;
      if (c.state === 'falling') {
        c.vy = Math.max(c.vy - 9.81 * dt, -7.5);      // parachute terminal sink
        c.vx *= 1 - dt * 0.55; c.vz *= 1 - dt * 0.55; // drag kills forward throw
        c.x += c.vx * dt; c.z += c.vz * dt; c.y += c.vy * dt;
        if (c.y <= 3) {
          c.y = 3; c.state = 'landed';
          const miss = Math.hypot(c.x - dropTarget.x, c.z - dropTarget.z);
          this.dropScore = Math.round(clamp(900 - miss * 6, 0, 900));
          this.score += this.dropScore;
          this.say(miss < dropTarget.r
            ? `Splashdown on target — ${Math.round(miss)} m from centre, +${this.dropScore}`
            : `Crate down ${Math.round(miss)} m off target, +${this.dropScore}`, 4.5);
          events.push('crate-landed');
        }
      }
    }

    for (const e of events) {
      if (e === 'touchdown' && s.touchdown) {
        this.bestSink = s.touchdown.sink;
        const home = s.touchdown.onStrip && s.speed < 30;
        const goalsDone = id === 'rings' ? this.ringIndex === ringCourse.length
          : id === 'drop' ? this.crate.state === 'landed'
          : true;
        if (home && goalsDone && this.time > 8) this.finish(s, true);
        else if (home) this.say('Touchdown at Ember Strip — objective still open, take off again');
        else this.say(s.touchdown.gear ? 'Rough field landing — the strip is smoother' : 'Belly scrape! Gear down next time (G)');
      }
      if (e === 'crash') this.finish(s, false, 'The Kitehawk is bent. The crew chief is not pleased.');
      if (e === 'splash') this.finish(s, false, 'Ditched in the bay. The fishing crew rows out to get you.');
      if (e === 'fuel-empty') this.say('Tank dry — you are a glider now. Nose down, keep speed.', 4);
    }
    if (s.fuel <= 0 && s.onGround && s.speed < 2 && !this.finished) {
      this.finish(s, false, 'Out of fuel and going nowhere. A long walk home.');
    }
  }

  dropCrate(s) {
    if (!this.crate || this.crate.state !== 'aboard' || s.onGround) return false;
    const c = this.crate;
    c.state = 'falling';
    c.x = s.x; c.y = s.y - 3; c.z = s.z;
    c.vx = Math.sin(s.heading) * s.speed * 0.92;
    c.vz = Math.cos(s.heading) * s.speed * 0.92;
    c.vy = s.vy - 1;
    this.say('Crate away!');
    return true;
  }

  finish(s, success, reason = '') {
    if (this.finished) return;
    this.finished = true;
    this.success = success;
    this.failReason = reason;
    if (success) {
      const sink = this.bestSink ?? 3;
      const landingBonus = Math.round(clamp(600 - sink * 130, 40, 600));
      const fuelBonus = Math.round(s.fuel * 4);
      const hullBonus = Math.round(s.hull * 3);
      const timeBonus = Math.max(0, Math.round(500 - this.time * 1.6));
      this.breakdown = { landingBonus, fuelBonus, hullBonus, timeBonus };
      this.score += landingBonus + fuelBonus + hullBonus + timeBonus;
    }
  }

  grade() {
    if (!this.success) return '—';
    const id = this.mission.id;
    const par = id === 'rings' ? 2900 : id === 'drop' ? 1900 : 1500;
    const ratio = this.score / par;
    return ratio > 1.05 ? 'S' : ratio > 0.88 ? 'A' : ratio > 0.7 ? 'B' : ratio > 0.5 ? 'C' : 'D';
  }
}
