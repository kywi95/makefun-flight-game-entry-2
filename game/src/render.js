// Scene renderer: a hand-rolled perspective projection over the heightfield.
// Sky and sun first, then terrain facets far-to-near, runway, rings, scenery
// billboards and clouds — all sorted by depth so nothing pops through.

import { VIEW, PALETTE, clamp, lerp, hash2, mixColor } from './config.js';
import { terrainHeight, terrainColor, scenery, ringCourse, dropTarget,
         runwayStart, runwayEnd, runwayDir, WORLD } from './world.js';
import { drawAircraftChase, drawCockpitFrame } from './aircraft.js';

const W = VIEW.width, H = VIEW.height;

// Camera sits behind and above the aircraft (chase) or at the pilot's eyes.
export function makeCamera(s, mode, time) {
  const fx = Math.sin(s.heading), fz = Math.cos(s.heading);
  const shake = s.shake * 5;
  const jx = Math.sin(time * 47) * shake, jy = Math.cos(time * 53) * shake;
  if (mode === 'cockpit') {
    return { x: s.x + fx * 2, y: s.y + 2.6, z: s.z + fz * 2,
             heading: s.heading, pitch: s.pitch * 0.85, bank: s.bank * 0.92, jx, jy };
  }
  const back = 46, up = 19;
  return { x: s.x - fx * back, y: s.y + up - s.pitch * 10, z: s.z - fz * back,
           heading: s.heading, pitch: s.pitch * 0.55 - 0.085, bank: s.bank * 0.55, jx, jy };
}

// Project a world point. Returns {x, y, depth, scale} or null behind camera.
export function project(cam, x, y, z) {
  const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
  const sinH = Math.sin(cam.heading), cosH = Math.cos(cam.heading);
  const fwd = dx * sinH + dz * cosH;
  if (fwd < 2) return null;
  let right = dx * cosH - dz * sinH;
  let up = dy - fwd * Math.tan(cam.pitch);
  const cosB = Math.cos(cam.bank), sinB = Math.sin(cam.bank);
  const r2 = right * cosB - up * sinB;
  const u2 = right * sinB + up * cosB;
  right = r2; up = u2;
  const scale = VIEW.focal / fwd;
  return {
    x: W / 2 + right * scale + cam.jx,
    y: H / 2 - up * scale + VIEW.horizonDip + cam.jy,
    depth: fwd, scale,
  };
}

function drawSky(ctx, cam, time) {
  const horizonY = H / 2 + VIEW.horizonDip + Math.tan(cam.pitch) * VIEW.focal;
  const sky = ctx.createLinearGradient(0, 0, 0, Math.max(horizonY, 60));
  sky.addColorStop(0, PALETTE.skyTop);
  sky.addColorStop(0.42, PALETTE.skyMid);
  sky.addColorStop(0.74, PALETTE.skyLow);
  sky.addColorStop(1, PALETTE.skyHorizon);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  // Dawn sun low in the east, with a halo and horizontal glare streaks.
  const sunAz = Math.atan2(1, 0.25); // east, a touch north
  const rel = Math.atan2(Math.sin(sunAz - cam.heading), Math.cos(sunAz - cam.heading));
  if (Math.abs(rel) < 1.5) {
    const sx = W / 2 + Math.tan(rel) * VIEW.focal;
    const sy = horizonY - 88 + Math.sin(time * 0.0);
    const halo = ctx.createRadialGradient(sx, sy, 4, sx, sy, 330);
    halo.addColorStop(0, 'rgba(255,246,214,0.95)');
    halo.addColorStop(0.18, PALETTE.sunGlow);
    halo.addColorStop(1, 'rgba(255,170,90,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(sx - 340, sy - 340, 680, 680);
    ctx.fillStyle = PALETTE.sun;
    ctx.beginPath(); ctx.arc(sx, sy, 34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,220,160,0.5)';
    for (let i = 0; i < 5; i++) {
      const w = 190 - i * 28;
      ctx.fillRect(sx - w / 2, sy + 44 + i * 17, w, 3.5);
    }
  }
  // High dawn cirrus bands.
  ctx.fillStyle = 'rgba(255,205,190,0.30)';
  for (let i = 0; i < 7; i++) {
    const y = 36 + i * 34 + hash2(i, 3) * 16;
    const drift = ((hash2(i, 4) * 1400 + time * (3 + i)) % 1600) - 200;
    const w = 260 + hash2(i, 5) * 420;
    ctx.beginPath();
    ctx.ellipse(drift - cam.heading * 120, y, w / 2, 5 + hash2(i, 6) * 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  return horizonY;
}

// Terrain as a camera-space grid of facets, far rows first. Lateral span
// widens with depth so the mesh covers the frame at every altitude.
function drawTerrain(ctx, cam, time) {
  const rows = 42, cols = 46;
  const depths = [];
  for (let i = 0; i <= rows; i++) depths.push(14 * Math.pow(1.155, i)); // to ~6.3 km
  const grid = [];
  const sinH = Math.sin(cam.heading), cosH = Math.cos(cam.heading);
  for (let r = 0; r <= rows; r++) {
    const d = depths[r];
    const halfSpan = d * 1.25 + 60;
    const row = [];
    for (let c = 0; c <= cols; c++) {
      const lat = -halfSpan + (2 * halfSpan * c) / cols;
      const wx = cam.x + sinH * d + cosH * lat;
      const wz = cam.z + cosH * d - sinH * lat;
      const h = terrainHeight(wx, wz);
      row.push({ wx, wz, h, p: project(cam, wx, Math.max(h, 0), wz) });
    }
    grid.push(row);
  }
  for (let r = rows - 1; r >= 0; r--) {
    for (let c = 0; c < cols; c++) {
      const a = grid[r][c], b = grid[r][c + 1], e = grid[r + 1][c + 1], f = grid[r + 1][c];
      if (!a.p || !b.p || !e.p || !f.p) continue;
      const hMid = (a.h + b.h + e.h + f.h) / 4;
      const slopeEast = clamp((b.h - a.h) / Math.max(24, depths[r] * 0.06), -1, 1);
      let color = terrainColor((a.wx + e.wx) / 2, (a.wz + e.wz) / 2, hMid, slopeEast);
      // Dawn haze swallows the far field into the sky colour.
      const haze = clamp((depths[r] - 1500) / 4200, 0, 0.78);
      if (haze > 0.02) color = mixColor(rgbToHex(color), '#e9b58c', haze);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(a.p.x, a.p.y); ctx.lineTo(b.p.x, b.p.y);
      ctx.lineTo(e.p.x, e.p.y); ctx.lineTo(f.p.x, f.p.y);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = color; ctx.lineWidth = 1.4; ctx.stroke();
      // Sun glitter on the water: bright flecks that shimmer with time.
      if (hMid < -2 && depths[r] < 2600) {
        const sparkle = hash2(Math.round(a.wx / 90), Math.round(a.wz / 90) + Math.floor(time * 2));
        if (sparkle > 0.86) {
          ctx.fillStyle = `rgba(255,225,170,${0.25 + sparkle * 0.3})`;
          const mx = (a.p.x + e.p.x) / 2, my = (a.p.y + e.p.y) / 2;
          const w = Math.max(2, (b.p.x - a.p.x) * 0.5);
          ctx.fillRect(mx - w / 2, my, w, Math.max(1.2, w * 0.08));
        }
      }
    }
  }
}

function rgbToHex(rgb) {
  const m = rgb.match(/\d+/g);
  if (!m) return rgb;
  return '#' + m.slice(0, 3).map((v) => Number(v).toString(16).padStart(2, '0')).join('');
}

function quad(ctx, pts, fill) {
  if (pts.some((p) => !p)) return;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath(); ctx.fill();
}

function drawRunway(ctx, cam, time) {
  const R = WORLD.runway, y = R.elevation + 0.35;
  const side = { x: runwayDir.z, z: -runwayDir.x };
  const corner = (along, lat) => project(cam,
    lerp(runwayStart.x, runwayEnd.x, along) + side.x * lat, y,
    lerp(runwayStart.z, runwayEnd.z, along) + side.z * lat);
  // Apron and strip.
  quad(ctx, [corner(-0.06, -R.width * 1.5), corner(-0.06, R.width * 1.5),
             corner(1.06, R.width * 1.5), corner(1.06, -R.width * 1.5)], '#8d8578');
  quad(ctx, [corner(0, -R.width / 2), corner(0, R.width / 2),
             corner(1, R.width / 2), corner(1, -R.width / 2)], '#333a44');
  // Threshold piano keys, centreline dashes, touchdown marks.
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    quad(ctx, [corner(0.012, i * 5.4 - 1.6), corner(0.012, i * 5.4 + 1.6),
               corner(0.075, i * 5.4 + 1.6), corner(0.075, i * 5.4 - 1.6)], '#f2f4f6');
  }
  for (let t = 0.12; t < 0.97; t += 0.085) {
    quad(ctx, [corner(t, -1.1), corner(t, 1.1), corner(t + 0.045, 1.1), corner(t + 0.045, -1.1)], '#f2f4f6');
  }
  for (const lat of [-9, 9]) {
    quad(ctx, [corner(0.16, lat - 2.4), corner(0.16, lat + 2.4),
               corner(0.24, lat + 2.4), corner(0.24, lat - 2.4)], '#f2f4f6');
  }
  // Edge lights glowing in the dawn gloom, threshold green, far end red.
  for (let t = 0; t <= 1.001; t += 0.0625) {
    for (const lat of [-R.width / 2 - 2.5, R.width / 2 + 2.5]) {
      const p = corner(t, lat);
      if (!p) continue;
      const r = clamp(900 / p.depth, 1.1, 5);
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3.4);
      const col = t === 0 ? '80,255,140' : t > 0.99 ? '255,80,70' : '255,214,120';
      g.addColorStop(0, `rgba(${col},0.95)`);
      g.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(p.x, p.y, r * 3.4, 0, Math.PI * 2); ctx.fill();
    }
  }
  // PAPI lights beside the touchdown zone.
  for (let i = 0; i < 4; i++) {
    const p = corner(0.20, -R.width / 2 - 9 - i * 0.001);
    if (!p) continue;
    ctx.fillStyle = i < 2 ? '#ffffff' : '#ff4040';
    const r = clamp(700 / p.depth, 1, 4);
    ctx.beginPath(); ctx.arc(p.x + i * r * 2.6, p.y, r, 0, Math.PI * 2); ctx.fill();
  }
  // Hangar, fuel drums and windsock at the apron.
  const hangar = project(cam, runwayStart.x + side.x * 95, y, runwayStart.z + side.z * 95);
  if (hangar) {
    const w = 62 * hangar.scale, h = 24 * hangar.scale;
    ctx.fillStyle = '#7c4a34';
    ctx.fillRect(hangar.x - w / 2, hangar.y - h, w, h);
    ctx.fillStyle = '#a85f3a';
    ctx.beginPath();
    ctx.moveTo(hangar.x - w / 2 - 4, hangar.y - h);
    ctx.quadraticCurveTo(hangar.x, hangar.y - h * 1.75, hangar.x + w / 2 + 4, hangar.y - h);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#2c2f36';
    ctx.fillRect(hangar.x - w * 0.32, hangar.y - h * 0.82, w * 0.64, h * 0.82);
    ctx.fillStyle = '#f5e9d2';
    ctx.font = `bold ${Math.max(7, 11 * hangar.scale)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    if (hangar.scale > 0.35) ctx.fillText('EMBER STRIP', hangar.x, hangar.y - h * 1.02);
  }
  const sock = project(cam, runwayStart.x - side.x * 55, y, runwayStart.z - side.z * 55);
  if (sock && sock.scale > 0.2) {
    const h = 17 * sock.scale;
    ctx.strokeStyle = '#d8dde3'; ctx.lineWidth = Math.max(1, 1.6 * sock.scale);
    ctx.beginPath(); ctx.moveTo(sock.x, sock.y); ctx.lineTo(sock.x, sock.y - h); ctx.stroke();
    const flap = Math.sin(time * 5) * 2.2 * sock.scale;
    ctx.fillStyle = '#ff7a2a';
    ctx.beginPath();
    ctx.moveTo(sock.x, sock.y - h);
    ctx.lineTo(sock.x + 15 * sock.scale, sock.y - h + 2.4 * sock.scale + flap);
    ctx.lineTo(sock.x, sock.y - h + 5 * sock.scale);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillRect(sock.x + 4.5 * sock.scale, sock.y - h + 0.8 * sock.scale, 3 * sock.scale, 3.6 * sock.scale);
  }
}

function drawDropTarget(ctx, cam, time, active) {
  const t = dropTarget;
  const centre = project(cam, t.x, 2.5, t.z);
  if (!centre) return;
  for (const [r, col] of [[t.r, 'rgba(255,210,62,0.30)'], [t.r * 0.62, 'rgba(255,120,60,0.35)'],
                          [t.r * 0.3, 'rgba(255,80,60,0.45)']]) {
    ctx.fillStyle = col;
    ctx.beginPath();
    for (let i = 0; i <= 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      const p = project(cam, t.x + Math.cos(a) * r, 2.5, t.z + Math.sin(a) * r);
      if (!p) continue;
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
    ctx.closePath(); ctx.fill();
  }
  if (active) { // smoke flare so the beach crew can be found from altitude
    for (let i = 0; i < 6; i++) {
      const rise = ((time * 0.24 + i / 6) % 1);
      const p = project(cam, t.x + Math.sin(rise * 7) * 7, 4 + rise * 95, t.z);
      if (!p) continue;
      ctx.fillStyle = `rgba(255,90,50,${0.5 * (1 - rise)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(2, (6 + rise * 26) * p.scale * 0.14), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawRing(ctx, cam, ring, state, time) {
  const centre = project(cam, ring.x, ring.y, ring.z);
  if (!centre) return;
  const pulse = state === 'next' ? 1 + Math.sin(time * 4.2) * 0.045 : 1;
  const r = ring.r * pulse;
  const pts = [];
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    // Rings face the course direction roughly: billboard circle in view space
    // is wrong for threading, so tilt by the ring's own facing stored on it.
    const lx = Math.cos(a) * r, ly = Math.sin(a) * r;
    const fx = Math.sin(ring.face ?? 0), fz = Math.cos(ring.face ?? 0);
    const p = project(cam, ring.x + lx * fz, ring.y + ly, ring.z - lx * fx);
    pts.push(p);
  }
  const col = state === 'next' ? PALETTE.ringNext
    : state === 'done' ? PALETTE.ringDone : PALETTE.ringLater;
  const width = clamp(1500 / centre.depth, 2, 15);
  ctx.lineCap = 'round';
  ctx.strokeStyle = state === 'next' ? 'rgba(255,170,40,0.35)' : 'rgba(20,40,60,0.25)';
  ctx.lineWidth = width * 2.5;
  tracePts(ctx, pts);
  ctx.strokeStyle = col;
  ctx.lineWidth = width;
  tracePts(ctx, pts);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = Math.max(1, width * 0.32);
  tracePts(ctx, pts);
  if (state === 'next') { // chevrons marching round the gold ring
    ctx.fillStyle = '#fff3cf';
    for (let i = 0; i < 8; i++) {
      const a = time * 1.6 + (i / 8) * Math.PI * 2;
      const p = pts[Math.floor(((a % (Math.PI * 2)) / (Math.PI * 2)) * 40) % 40];
      if (p) { ctx.beginPath(); ctx.arc(p.x, p.y, width * 0.55, 0, Math.PI * 2); ctx.fill(); }
    }
  }
}

function tracePts(ctx, pts) {
  ctx.beginPath();
  let started = false;
  for (const p of pts) {
    if (!p) { started = false; continue; }
    if (!started) { ctx.moveTo(p.x, p.y); started = true; } else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
}

// Ring facings: each ring faces the previous point of the course.
ringCourse.forEach((ring, i) => {
  const prev = i === 0 ? { x: WORLD.runway.x, z: WORLD.runway.z } : ringCourse[i - 1];
  ring.face = Math.atan2(ring.x - prev.x, ring.z - prev.z);
});

function drawSceneryItem(ctx, cam, item, time) {
  const base = project(cam, item.x, item.y, item.z);
  if (!base || base.depth > 3400) return;
  const s = item.size * base.scale;
  if (s < 2.2) return;
  const x = base.x, y = base.y;
  if (item.kind === 'pine') {
    ctx.fillStyle = '#5a4230';
    ctx.fillRect(x - s * 0.035, y - s * 0.22, s * 0.07, s * 0.22);
    const greens = ['#2c5f3e', '#35704a', '#3f7d4a'];
    for (let i = 0; i < 3; i++) {
      const w = s * (0.62 - i * 0.16), top = y - s * (0.55 + i * 0.3);
      ctx.fillStyle = greens[i];
      ctx.beginPath();
      ctx.moveTo(x - w / 2, y - s * (0.18 + i * 0.3));
      ctx.lineTo(x, top);
      ctx.lineTo(x + w / 2, y - s * (0.18 + i * 0.3));
      ctx.closePath(); ctx.fill();
    }
  } else if (item.kind === 'palm') {
    const lean = (hash2(item.seed, 2) - 0.5) * 0.5;
    ctx.strokeStyle = '#8a6a48'; ctx.lineWidth = Math.max(1.2, s * 0.06); ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + lean * s * 0.4, y - s * 0.6, x + lean * s, y - s);
    ctx.stroke();
    ctx.strokeStyle = '#3e8a4e'; ctx.lineWidth = Math.max(1.2, s * 0.055);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + hash2(item.seed, i);
      ctx.beginPath();
      ctx.moveTo(x + lean * s, y - s);
      ctx.quadraticCurveTo(
        x + lean * s + Math.cos(a) * s * 0.42, y - s - Math.abs(Math.sin(a)) * s * 0.3,
        x + lean * s + Math.cos(a) * s * 0.62, y - s + s * 0.22);
      ctx.stroke();
    }
  } else if (item.kind === 'house') {
    const w = s * 1.25, h = s * 0.62;
    const walls = ['#f3e3c2', '#eec9a8', '#dfe8dd', '#f0d5d5'][item.seed % 4];
    ctx.fillStyle = walls;
    ctx.fillRect(x - w / 2, y - h, w, h);
    ctx.fillStyle = item.hue > 0.5 ? '#b5502f' : '#7c5a44';
    ctx.beginPath();
    ctx.moveTo(x - w / 2 - s * 0.1, y - h);
    ctx.lineTo(x, y - h - s * 0.42);
    ctx.lineTo(x + w / 2 + s * 0.1, y - h);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd98a'; // dawn windows still lit
    const cols = 3;
    for (let i = 0; i < cols; i++) {
      if (hash2(item.seed, i + 20) > 0.35) {
        ctx.fillRect(x - w / 2 + w * (0.14 + i * 0.3), y - h * 0.72, w * 0.16, h * 0.34);
      }
    }
    ctx.fillStyle = '#5a4230';
    ctx.fillRect(x - w * 0.07, y - h * 0.55, w * 0.14, h * 0.55);
  } else if (item.kind === 'lighthouse') {
    const h = s, w = s * 0.30;
    for (let i = 0; i < 5; i++) {
      const t0 = i / 5, t1 = (i + 1) / 5;
      ctx.fillStyle = i % 2 ? '#e8481f' : '#fdf3df';
      ctx.beginPath();
      ctx.moveTo(x - w / 2 * (1 - t0 * 0.45), y - h * t0);
      ctx.lineTo(x + w / 2 * (1 - t0 * 0.45), y - h * t0);
      ctx.lineTo(x + w / 2 * (1 - t1 * 0.45), y - h * t1);
      ctx.lineTo(x - w / 2 * (1 - t1 * 0.45), y - h * t1);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#232a36';
    ctx.fillRect(x - w * 0.34, y - h * 1.08, w * 0.68, h * 0.1);
    const lampY = y - h * 1.13;
    ctx.fillStyle = '#ffe9a8';
    ctx.fillRect(x - w * 0.2, lampY - h * 0.05, w * 0.4, h * 0.09);
    // Rotating beam sweeping the dawn.
    const beamA = time * 0.7;
    const beamLen = s * 7;
    const grad = ctx.createLinearGradient(x, lampY, x + Math.cos(beamA) * beamLen, lampY + Math.sin(beamA) * beamLen * 0.24);
    grad.addColorStop(0, 'rgba(255,233,168,0.34)');
    grad.addColorStop(1, 'rgba(255,233,168,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(x, lampY);
    ctx.lineTo(x + Math.cos(beamA) * beamLen, lampY + Math.sin(beamA) * beamLen * 0.24 - s * 0.5);
    ctx.lineTo(x + Math.cos(beamA) * beamLen, lampY + Math.sin(beamA) * beamLen * 0.24 + s * 0.5);
    ctx.closePath(); ctx.fill();
  } else if (item.kind === 'rock') {
    ctx.fillStyle = '#5d565e';
    ctx.beginPath();
    ctx.moveTo(x - s * 0.6, y);
    ctx.lineTo(x - s * 0.25, y - s * 0.55);
    ctx.lineTo(x + s * 0.2, y - s * 0.8);
    ctx.lineTo(x + s * 0.6, y);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillRect(x - s * 0.75, y - 1.5, s * 1.5, 2.5);
  }
}

const clouds = [];
for (let i = 0; i < 42; i++) {
  clouds.push({
    x: (hash2(i, 61) - 0.5) * 7000,
    z: (hash2(i, 62) - 0.5) * 7000,
    y: 430 + hash2(i, 63) * 380,
    size: 190 + hash2(i, 64) * 330,
    seed: i,
  });
}

function drawCloud(ctx, cam, cloud, time) {
  const drift = (time * 4) % 7000;
  const p = project(cam, cloud.x + drift * 0.14, cloud.y, cloud.z);
  if (!p || p.depth > 6500) return;
  const s = cloud.size * p.scale;
  if (s < 14) return;
  for (let i = 0; i < 6; i++) {
    const ox = (hash2(cloud.seed, i) - 0.5) * s * 1.15;
    const oy = (hash2(cloud.seed, i + 9) - 0.5) * s * 0.22;
    const r = s * (0.20 + hash2(cloud.seed, i + 18) * 0.2);
    ctx.fillStyle = i % 2 ? PALETTE.cloud : PALETTE.cloudShade;
    ctx.beginPath();
    ctx.ellipse(p.x + ox, p.y + oy, r, r * 0.46, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,214,170,0.5)'; // dawn-lit bellies
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + s * 0.10, s * 0.55, s * 0.09, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawCrate(ctx, cam, crate, time) {
  if (!crate || crate.state === 'aboard') return;
  const p = project(cam, crate.x, crate.y, crate.z);
  if (!p) return;
  const s = clamp(9 * p.scale, 3, 90);
  if (crate.state === 'falling') {
    const sway = Math.sin(time * 2.2) * s * 0.16;
    ctx.fillStyle = '#ff8c3a';
    ctx.beginPath();
    ctx.ellipse(p.x + sway, p.y - s * 1.7, s * 1.25, s * 0.62, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fdf3df';
    ctx.beginPath();
    ctx.ellipse(p.x + sway, p.y - s * 1.7, s * 0.45, s * 0.62, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,36,30,0.7)'; ctx.lineWidth = Math.max(1, s * 0.05);
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(p.x + sway + side * s * 1.2, p.y - s * 1.7);
      ctx.lineTo(p.x, p.y - s * 0.4);
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#8a6a3f';
  ctx.fillRect(p.x - s * 0.55, p.y - s * 0.55, s * 1.1, s * 1.1);
  ctx.strokeStyle = '#5f4726'; ctx.lineWidth = Math.max(1, s * 0.07);
  ctx.strokeRect(p.x - s * 0.55, p.y - s * 0.55, s * 1.1, s * 1.1);
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(p.x, p.y, s * 0.34, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = PALETTE.paint;
  ctx.fillRect(p.x - s * 0.09, p.y - s * 0.24, s * 0.18, s * 0.48);
  ctx.fillRect(p.x - s * 0.24, p.y - s * 0.09, s * 0.48, s * 0.18);
}

// Volcano smoke plume: a lazy column of ash puffs over the crater.
function drawPlume(ctx, cam, time) {
  const v = WORLD.volcano;
  for (let i = 0; i < 14; i++) {
    const t = (time * 0.045 + i / 14) % 1;
    const x = v.x + t * 260 + Math.sin(t * 11 + i) * 26;
    const y = v.height - 60 + t * 430;
    const p = project(cam, x, y, v.z - t * 90);
    if (!p) continue;
    const r = (26 + t * 150) * p.scale;
    ctx.fillStyle = `rgba(226,205,205,${0.34 * (1 - t * 0.75)})`;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r, r * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Full scene. `view` = { mode, run, time } — run may be null on the title.
export function drawScene(ctx, s, view) {
  const cam = makeCamera(s, view.mode, view.time);
  drawSky(ctx, cam, view.time);
  drawTerrain(ctx, cam, view.time);
  drawRunway(ctx, cam, view.time);
  if (view.run?.mission.id === 'drop') {
    drawDropTarget(ctx, cam, view.time, view.run.crate.state === 'aboard');
  }
  // Depth-sorted billboards: scenery, rings, crate, plume, clouds.
  const drawables = [];
  for (const item of scenery) {
    const d = Math.hypot(item.x - cam.x, item.z - cam.z);
    if (d < 3500) drawables.push({ d, draw: () => drawSceneryItem(ctx, cam, item, view.time) });
  }
  if (view.run?.mission.id === 'rings') {
    ringCourse.forEach((ring, i) => {
      const state = i < view.run.ringIndex ? 'done' : i === view.run.ringIndex ? 'next' : 'later';
      const d = Math.hypot(ring.x - cam.x, ring.z - cam.z);
      drawables.push({ d, draw: () => drawRing(ctx, cam, ring, state, view.time) });
    });
  }
  if (view.run?.crate) {
    const c = view.run.crate;
    drawables.push({ d: Math.hypot(c.x - cam.x, c.z - cam.z),
                     draw: () => drawCrate(ctx, cam, c, view.time) });
  }
  drawables.push({ d: Math.hypot(WORLD.volcano.x - cam.x, WORLD.volcano.z - cam.z),
                   draw: () => drawPlume(ctx, cam, view.time) });
  for (const cloud of clouds) {
    const d = Math.hypot(cloud.x - cam.x, cloud.z - cam.z);
    drawables.push({ d: d + 900, draw: () => drawCloud(ctx, cam, cloud, view.time) });
  }
  drawables.sort((a, b) => b.d - a.d);
  for (const item of drawables) item.draw();

  if (view.mode === 'cockpit') {
    drawCockpitFrame(ctx, W, H, s, view.time);
  } else {
    const scale = 470; // wingspan px: big in frame, terrain still readable
    drawAircraftChase(ctx, W / 2, H * 0.615, scale, s, view.time);
    // Soft shadow blob when low over the ground.
    const groundY = Math.max(terrainHeight(s.x, s.z), 0);
    const agl = s.y - groundY;
    if (agl < 130) {
      const p = project(cam, s.x, groundY + 0.4, s.z);
      if (p) {
        ctx.fillStyle = `rgba(20,26,30,${0.34 * (1 - agl / 130)})`;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, 12 * p.scale * 2.6, 3.2 * p.scale * 2.6, -s.bank * 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  return cam;
}
