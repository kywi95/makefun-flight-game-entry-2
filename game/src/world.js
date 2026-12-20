// The island of Sora Cay: one heightfield, one volcano, one runway,
// a village, a lighthouse and the rescue ring course. Pure data + queries;
// render.js turns this into pixels, physics.js asks it how high the ground is.

import { WORLD, clamp, lerp, fbm, hash2 } from './config.js';

export { WORLD };

const R = WORLD.runway;
export const runwayDir = { x: Math.sin(R.heading), z: Math.cos(R.heading) };
export const runwayStart = {
  x: R.x - runwayDir.x * R.length / 2,
  z: R.z - runwayDir.z * R.length / 2,
};
export const runwayEnd = {
  x: R.x + runwayDir.x * R.length / 2,
  z: R.z + runwayDir.z * R.length / 2,
};

// Distance from a point to the runway centreline segment, plus how far
// along it (0 at the threshold, 1 at the far end).
export function runwayFrame(x, z) {
  const dx = x - runwayStart.x, dz = z - runwayStart.z;
  const along = clamp((dx * runwayDir.x + dz * runwayDir.z) / R.length, -0.4, 1.4);
  const px = runwayStart.x + runwayDir.x * R.length * along;
  const pz = runwayStart.z + runwayDir.z * R.length * along;
  return { along, lateral: Math.hypot(x - px, z - pz) };
}

export function terrainHeight(x, z) {
  const dist = Math.hypot(x, z);
  // Island dome with a ragged coastline.
  const coast = WORLD.islandRadius * (0.82 + 0.36 * fbm(x * 0.00045 + 7, z * 0.00045 - 3, 3));
  let h = 210 * Math.pow(clamp(1 - dist / coast, 0, 1), 1.6);
  h += 130 * fbm(x * 0.0011, z * 0.0011, 4) * clamp(h / 90, 0, 1);
  h += 26 * fbm(x * 0.006, z * 0.006, 3) * clamp(h / 60, 0, 1);
  // Mount Ember: a cone with a crater bowl and a lava throat.
  const v = WORLD.volcano;
  const vd = Math.hypot(x - v.x, z - v.z);
  if (vd < 1250) {
    const cone = v.height * Math.pow(clamp(1 - vd / 1250, 0, 1), 1.35);
    const bowl = vd < v.crater ? -95 * Math.cos((vd / v.crater) * Math.PI * 0.5) ** 2 : 0;
    const gullies = 34 * fbm(Math.atan2(z - v.z, x - v.x) * 2.4, vd * 0.004, 3) * clamp(cone / 300, 0, 1);
    h = Math.max(h, cone + bowl + gullies);
  }
  // Sea floor shelves away so the shore reads as shallows, then deep water.
  if (h < 4) h = lerp(-46, h, clamp((h + 46) / 50, 0, 1));
  // Flatten a bench for the airstrip and its apron.
  const rf = runwayFrame(x, z);
  const bench = clamp(1 - Math.max(0, rf.lateral - 70) / 260, 0, 1)
    * clamp(1 - Math.max(0, Math.abs(rf.along - 0.5) - 0.62) / 0.35, 0, 1);
  if (bench > 0) h = lerp(h, R.elevation, Math.pow(bench, 1.5));
  // Departure/approach corridor: terrain may rise only gently along the
  // extended centreline, so a climb-out never flies into a hillside.
  const beyond = Math.max(0, Math.abs(rf.along - 0.5) - 0.5) * R.length;
  if (rf.lateral < 420 && beyond > 0) {
    const cap = R.elevation + beyond * 0.034 + rf.lateral * 0.17;
    if (h > cap) h = lerp(h, cap, clamp(1 - rf.lateral / 420, 0, 1));
  }
  // Village terrace.
  const vil = Math.hypot(x - WORLD.village.x, z - WORLD.village.z);
  if (vil < 420) h = lerp(h, 34, clamp(1 - vil / 420, 0, 1) * 0.75);
  return h;
}

export const groundAt = (x, z) => Math.max(terrainHeight(x, z), 0);
export const isWater = (x, z) => terrainHeight(x, z) < 1.2;

// Colour of one terrain facet, by height, steepness and biome noise.
// Sun comes from the east (+x), so east-facing slopes catch the dawn.
export function terrainColor(x, z, h, slopeEast) {
  const n = fbm(x * 0.004 + 21, z * 0.004 - 9, 3);
  let base;
  if (h < 0.5) base = h > -9 ? '#2b93a4' : h > -26 ? '#1d7a8c' : '#14586e';
  else if (h < 5) base = '#e8cf9a';                       // beach sand
  else if (h < 70) base = n > 0.58 ? '#6fae5c' : '#5d9c59';
  else if (h < 190) base = n > 0.52 ? '#3f7d4a' : '#4c8a52';
  else if (h < 330) base = n > 0.55 ? '#2c5f3e' : '#38684a';
  else if (h < 470) base = n > 0.5 ? '#6d5b52' : '#7a6a63';
  else if (h < 545) base = '#4a4048';                     // ash fields
  else base = '#f4ede2';                                  // summit cap
  // Lava seam glowing on the crater's south-east flank.
  const v = WORLD.volcano;
  const vd = Math.hypot(x - v.x, z - v.z);
  const seam = Math.abs(Math.atan2(z - v.z, x - v.x) + 0.7) < 0.09 && vd > 90 && vd < 430;
  if (seam && h > 300) return '#ff6a2a';
  const shade = clamp(0.82 + slopeEast * 0.55 + (n - 0.5) * 0.16, 0.55, 1.22);
  const r = Math.min(255, parseInt(base.slice(1, 3), 16) * shade);
  const g = Math.min(255, parseInt(base.slice(3, 5), 16) * shade);
  const b = Math.min(255, parseInt(base.slice(5, 7), 16) * shade);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

// Scenery placed once, deterministically: pines on the slopes, palms by the
// shore, houses in the village, rocks in the shallows.
export const scenery = buildScenery();
function buildScenery() {
  const items = [];
  for (let i = 0; i < 2600 && items.length < 900; i++) {
    const x = (hash2(i, 11) - 0.5) * 5200;
    const z = (hash2(i, 47) - 0.5) * 5200;
    const h = terrainHeight(x, z);
    if (h < 3 || h > 430) continue;
    if (runwayFrame(x, z).lateral < 95) continue;
    const kind = h < 16 ? 'palm' : 'pine';
    items.push({ kind, x, z, y: h, size: 13 + hash2(i, 91) * 15, seed: i });
  }
  for (let i = 0; i < 46; i++) {
    const a = hash2(i, 5) * Math.PI * 2, r = 40 + hash2(i, 6) * 300;
    const x = WORLD.village.x + Math.cos(a) * r;
    const z = WORLD.village.z + Math.sin(a) * r;
    items.push({ kind: 'house', x, z, y: terrainHeight(x, z), size: 17 + hash2(i, 8) * 10,
                 seed: 5000 + i, hue: hash2(i, 9) });
  }
  items.push({ kind: 'lighthouse', x: WORLD.lighthouse.x, z: WORLD.lighthouse.z,
               y: Math.max(terrainHeight(WORLD.lighthouse.x, WORLD.lighthouse.z), 2), size: 64, seed: 777 });
  for (let i = 0; i < 60; i++) {
    const a = hash2(i, 31) * Math.PI * 2, r = 1900 + hash2(i, 32) * 900;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const h = terrainHeight(x, z);
    if (h < -14 && h > -40) items.push({ kind: 'rock', x, z, y: 0, size: 10 + hash2(i, 33) * 16, seed: 9000 + i });
  }
  return items;
}

// The rescue ring course: a climbing circuit from the strip, round the
// lighthouse, over the village, past the crater rim and home.
export const ringCourse = [
  { x: -180, z: -260, y: 150, r: 42 },
  { x: -760, z: 180, y: 210, r: 42 },
  { x: -1560, z: -260, y: 170, r: 44 },
  { x: -1180, z: 760, y: 260, r: 42 },
  { x: -240, z: 1180, y: 330, r: 44 },
  { x: 620, z: 1320, y: 470, r: 46 },
  { x: 1240, z: 760, y: 380, r: 44 },
  { x: 640, z: -240, y: 240, r: 42 },
];

export const dropTarget = { x: WORLD.beach.x, z: WORLD.beach.z, r: 95 };
export const places = [
  { name: 'Ember Strip', x: R.x, z: R.z },
  { name: 'Sora Village', x: WORLD.village.x, z: WORLD.village.z },
  { name: 'Mount Ember', x: WORLD.volcano.x, z: WORLD.volcano.z },
  { name: 'Cay Light', x: WORLD.lighthouse.x, z: WORLD.lighthouse.z },
  { name: 'Turtle Beach', x: WORLD.beach.x, z: WORLD.beach.z },
];
