// Ember Peak Rescue — shared constants, palette and small math helpers.
// One job: numbers every other module agrees on.

export const VIEW = { width: 1280, height: 720, focal: 760, horizonDip: 26 };

export const PLANE = {
  name: 'Kitehawk KH-3 "Ember"',
  maxSpeed: 78,          // m/s, about 152 kt
  cruiseSpeed: 52,
  stallSpeed: 24,        // clean; flaps lower it, bank raises it
  stallSpeedFlaps: 19,
  rotateSpeed: 27,
  maxBank: 1.05,         // radians
  maxPitch: 0.52,
  fuelCapacity: 100,     // percent units, shown on the gauge
  fuelBurnIdle: 0.16,    // percent per second at idle
  fuelBurnFull: 0.85,    // percent per second at full throttle
  hullMax: 100,
};

export const WORLD = {
  seaLevel: 0,
  islandRadius: 2600,
  volcano: { x: 1050, z: 1650, height: 620, crater: 150 },
  runway: { x: -350, z: -900, heading: 0.32, length: 620, width: 46, elevation: 14 },
  village: { x: -980, z: 240 },
  beach: { x: 420, z: -1560 },
  lighthouse: { x: -1720, z: -420 },
};

// Dawn palette: apricot sky, teal sea, ember-orange rescue paint.
export const PALETTE = {
  skyTop: '#2b3a6b', skyMid: '#7d6aa8', skyLow: '#f2a65a', skyHorizon: '#ffd9a0',
  sun: '#fff3cf', sunGlow: 'rgba(255,190,110,0.55)',
  seaDeep: '#14586e', seaMid: '#1d7a8c', seaSparkle: '#bfe8dd',
  sand: '#e8cf9a', grassLow: '#5d9c59', grassHigh: '#3f7d4a', forest: '#2c5f3e',
  rock: '#7a6a63', rockDark: '#55463f', ash: '#4a4048', lava: '#ff6a2a',
  snow: '#f4ede2', cloud: 'rgba(255,240,225,0.92)', cloudShade: 'rgba(214,178,190,0.75)',
  paint: '#e8481f', paintDark: '#b52f12', cream: '#fdf3df', teal: '#14707e',
  glass: '#bfe6f2', ink: '#17202e', panel: 'rgba(16,22,34,0.88)',
  hudGreen: '#8dffb0', hudAmber: '#ffc857', hudRed: '#ff5a4e', hudCyan: '#7fe7ff',
  ringNext: '#ffd23e', ringLater: 'rgba(127,231,255,0.85)', ringDone: 'rgba(141,255,176,0.5)',
};

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const deg = (rad) => ((rad * 180) / Math.PI % 360 + 360) % 360;
export const knots = (ms) => Math.round(ms * 1.94384);
export const feet = (m) => Math.round(m * 3.28084);
export const fpm = (ms) => Math.round(ms * 196.85 / 10) * 10;

// Deterministic value noise so terrain, trees and clouds never shuffle
// between frames or between screenshot runs.
export function hash2(x, z) {
  let h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return h - Math.floor(h);
}
export function smoothNoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  return lerp(
    lerp(hash2(xi, zi), hash2(xi + 1, zi), u),
    lerp(hash2(xi, zi + 1), hash2(xi + 1, zi + 1), u), v);
}
export function fbm(x, z, octaves = 4) {
  let sum = 0, amp = 0.5, freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amp * smoothNoise(x * freq, z * freq);
    amp *= 0.5; freq *= 2.13;
  }
  return sum;
}

// Mix two #rrggbb colours; t=0 gives a, t=1 gives b.
export function mixColor(a, b, t) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const c = pa.map((v, i) => Math.round(lerp(v, pb[i], clamp(t, 0, 1))));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}
