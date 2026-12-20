// Instruments and HUD: heading tape, speed and altitude tapes, a lit
// six-pack cluster (attitude, airspeed, altimeter, turn, heading, VSI),
// fuel/hull/throttle bars, flap & gear lamps, a minimap and the objective
// banner. Altitude, speed and heading are always on screen, big.

import { VIEW, PALETTE, clamp, deg, knots, feet, fpm, wrapAngle } from './config.js';
import { stallSpeedNow } from './physics.js';
import { ringCourse, places, WORLD, terrainHeight } from './world.js';

const W = VIEW.width, H = VIEW.height;
const FONT = 'system-ui, "Segoe UI", sans-serif';

function panel(ctx, x, y, w, h, r = 12) {
  ctx.fillStyle = PALETTE.panel;
  ctx.strokeStyle = 'rgba(255,190,120,0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill(); ctx.stroke();
}

function label(ctx, text, x, y, size, color = '#cfe0ee', align = 'center', weight = 600) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.fillText(text, x, y);
}

export function drawHeadingTape(ctx, s) {
  const cx = W / 2, y = 16, w = 460, h = 46;
  panel(ctx, cx - w / 2, y, w, h, 10);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(cx - w / 2, y, w, h, 10); ctx.clip();
  const headingDeg = deg(s.heading);
  const pxPerDeg = 3.4;
  for (let d = -70; d <= 70; d += 5) {
    const hd = Math.round((headingDeg + d) / 5) * 5;
    const x = cx + (hd - headingDeg) * pxPerDeg;
    if (x < cx - w / 2 + 6 || x > cx + w / 2 - 6) continue;
    const norm = ((hd % 360) + 360) % 360;
    const major = norm % 30 === 0;
    ctx.strokeStyle = major ? '#e8eef6' : 'rgba(200,216,232,0.55)';
    ctx.lineWidth = major ? 2.4 : 1.4;
    ctx.beginPath(); ctx.moveTo(x, y + h - 8); ctx.lineTo(x, y + h - (major ? 22 : 15)); ctx.stroke();
    if (major) {
      const card = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[norm];
      label(ctx, card ?? String(norm / 10).padStart(2, '0'), x, y + 21, card ? 19 : 15,
            card ? PALETTE.hudAmber : '#e8eef6', 'center', 800);
    }
  }
  ctx.restore();
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.beginPath();
  ctx.moveTo(cx - 8, y + h + 2); ctx.lineTo(cx + 8, y + h + 2); ctx.lineTo(cx, y + h - 9);
  ctx.closePath(); ctx.fill();
  label(ctx, `HDG ${String(Math.round(headingDeg)).padStart(3, '0')}°`, cx, y + h + 24, 17, '#fff', 'center', 800);
}

// Vertical tape (speed on the left, altitude on the right) with a big
// digital readout in a bug box at its centre.
function drawTape(ctx, x, value, step, format, title, unit, dangerBelow = null) {
  const w = 96, h = 330, y = H / 2 - h / 2 - 30;
  panel(ctx, x, y, w, h, 10);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.clip();
  const pxPerUnit = h / (step * 7);
  const base = Math.round(value / step) * step;
  for (let i = -5; i <= 5; i++) {
    const v = base + i * step;
    if (v < 0) continue;
    const ty = y + h / 2 - (v - value) * pxPerUnit;
    if (ty < y + 12 || ty > y + h - 12) continue;
    ctx.strokeStyle = 'rgba(200,216,232,0.6)';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x + w - 16, ty); ctx.lineTo(x + w - 5, ty); ctx.stroke();
    label(ctx, format(v), x + w - 22, ty + 5, 15, '#dbe7f2', 'right', 700);
  }
  if (dangerBelow !== null) {
    const dy = y + h / 2 - (dangerBelow - value) * pxPerUnit;
    ctx.fillStyle = 'rgba(255,70,55,0.75)';
    ctx.fillRect(x + w - 7, Math.max(y, dy), 5, y + h - Math.max(y, dy));
  }
  ctx.restore();
  // Bug box with the live value.
  ctx.fillStyle = '#0b101c';
  ctx.strokeStyle = PALETTE.hudAmber; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x - 4, y + h / 2 - 24, w + 8, 48, 8); ctx.fill(); ctx.stroke();
  label(ctx, format(Math.round(value)), x + w / 2, y + h / 2 + 9, 27, '#fff', 'center', 800);
  label(ctx, `${title} ${unit}`, x + w / 2, y - 10, 14, '#ffd9a0', 'center', 800);
}

function gaugeFace(ctx, cx, cy, r, title) {
  const g = ctx.createRadialGradient(cx - r * 0.4, cy - r * 0.4, r * 0.2, cx, cy, r);
  g.addColorStop(0, '#2a3446'); g.addColorStop(1, '#11161f');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#6d7a8d'; ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,190,120,0.5)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(cx, cy, r - 3.5, 0, Math.PI * 2); ctx.stroke();
  if (title) label(ctx, title, cx, cy + r * 0.62, r * 0.24, '#9fb4c9', 'center', 700);
}

function needle(ctx, cx, cy, r, angle, color = '#ffb347', width = 3.4) {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - Math.sin(angle) * r * 0.18, cy + Math.cos(angle) * r * 0.18);
  ctx.lineTo(cx + Math.sin(angle) * r * 0.82, cy - Math.cos(angle) * r * 0.82);
  ctx.stroke();
  ctx.fillStyle = '#e8eef6';
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.09, 0, Math.PI * 2); ctx.fill();
}

function tickRing(ctx, cx, cy, r, count, startAngle, sweep, labels = {}) {
  for (let i = 0; i <= count; i++) {
    const a = startAngle + (i / count) * sweep;
    const major = i % (count / 10 === 2 ? 2 : 1) === 0;
    ctx.strokeStyle = '#dbe7f2'; ctx.lineWidth = major ? 2.4 : 1.3;
    ctx.beginPath();
    ctx.moveTo(cx + Math.sin(a) * r * 0.86, cy - Math.cos(a) * r * 0.86);
    ctx.lineTo(cx + Math.sin(a) * r * 0.97, cy - Math.cos(a) * r * 0.97);
    ctx.stroke();
    if (labels[i] !== undefined) {
      label(ctx, labels[i], cx + Math.sin(a) * r * 0.68, cy - Math.cos(a) * r * 0.68 + r * 0.09,
            r * 0.26, '#e8eef6', 'center', 700);
    }
  }
}

export function drawAttitude(ctx, cx, cy, r, s) {
  gaugeFace(ctx, cx, cy, r, '');
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r - 4, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-s.bank);
  const pitchPx = clamp(s.pitch, -0.6, 0.6) * r * 1.5;
  ctx.fillStyle = '#4a90c4';
  ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#8a5a34';
  ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#fff';
  ctx.fillRect(-r * 1.6, pitchPx - 1.6, r * 3.2, 3.2);
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2;
  for (const d of [-20, -10, 10, 20]) {
    const y = pitchPx - d * r * 0.026;
    const w = (Math.abs(d) === 20 ? 0.34 : 0.22) * r;
    ctx.beginPath(); ctx.moveTo(-w, y); ctx.lineTo(w, y); ctx.stroke();
  }
  ctx.restore();
  // Fixed aircraft symbol + bank pointer.
  ctx.strokeStyle = PALETTE.hudAmber; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy); ctx.lineTo(cx - r * 0.2, cy); ctx.lineTo(cx - r * 0.2, cy + r * 0.14);
  ctx.moveTo(cx + r * 0.62, cy); ctx.lineTo(cx + r * 0.2, cy); ctx.lineTo(cx + r * 0.2, cy + r * 0.14);
  ctx.stroke();
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.beginPath(); ctx.arc(cx, cy, 3.6, 0, Math.PI * 2); ctx.fill();
  const ba = clamp(s.bank, -1.1, 1.1);
  ctx.beginPath();
  ctx.moveTo(cx + Math.sin(ba) * (r - 8), cy - Math.cos(ba) * (r - 8));
  ctx.lineTo(cx + Math.sin(ba - 0.09) * (r - 19), cy - Math.cos(ba - 0.09) * (r - 19));
  ctx.lineTo(cx + Math.sin(ba + 0.09) * (r - 19), cy - Math.cos(ba + 0.09) * (r - 19));
  ctx.closePath(); ctx.fill();
}

export function drawAirspeed(ctx, cx, cy, r, s) {
  gaugeFace(ctx, cx, cy, r, 'KNOTS');
  const start = -2.35, sweep = 4.7;
  const toAngle = (kt) => start + clamp(kt / 170, 0, 1) * sweep;
  // Coloured arcs: white flap range, green normal, yellow caution, red line.
  const arc = (from, to, color, width = 5) => {
    ctx.strokeStyle = color; ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.9, toAngle(from) - Math.PI / 2, toAngle(to) - Math.PI / 2);
    ctx.stroke();
  };
  arc(37, 85, '#e8eef6'); arc(47, 130, '#3ddc74'); arc(130, 158, '#ffc857'); arc(158, 160, '#ff5a4e', 7);
  const labels = {};
  for (let i = 0; i <= 8; i++) labels[i * 2] = String(i * 20);
  tickRing(ctx, cx, cy, r, 17, start, sweep, labels);
  needle(ctx, cx, cy, r, toAngle(knots(s.speed)));
  label(ctx, String(knots(s.speed)), cx, cy + r * 0.34, r * 0.34, '#fff', 'center', 800);
}

export function drawAltimeter(ctx, cx, cy, r, s) {
  gaugeFace(ctx, cx, cy, r, 'ALT FT');
  const labels = {};
  for (let i = 0; i < 10; i++) labels[i] = String(i);
  tickRing(ctx, cx, cy, r, 10, 0, Math.PI * 2 * 0.999, labels);
  const altFt = feet(Math.max(0, s.y));
  needle(ctx, cx, cy, r, ((altFt % 1000) / 1000) * Math.PI * 2);
  needle(ctx, cx, cy, r * 0.62, ((altFt % 10000) / 10000) * Math.PI * 2, '#e8eef6', 5);
  label(ctx, altFt.toLocaleString('en-US'), cx, cy + r * 0.36, r * 0.3, '#fff', 'center', 800);
}

export function drawVsi(ctx, cx, cy, r, s) {
  gaugeFace(ctx, cx, cy, r, 'VSI');
  const labels = { 0: '0', 2: '5', 4: '10', 6: '15', 8: '20' };
  tickRing(ctx, cx, cy, r, 8, -Math.PI / 2, Math.PI, labels);
  label(ctx, 'UP', cx, cy - r * 0.42, r * 0.22, '#9fb4c9', 'center', 700);
  const v = clamp(fpm(s.vy) / 2000, -1, 1);
  needle(ctx, cx, cy, r, v * Math.PI / 2 - 0, v < -0.55 ? PALETTE.hudRed : '#ffb347');
  label(ctx, `${fpm(s.vy) > 0 ? '+' : ''}${fpm(s.vy)}`, cx, cy + r * 0.36, r * 0.27, '#fff', 'center', 800);
}

export function drawTurnCoordinator(ctx, cx, cy, r, s) {
  gaugeFace(ctx, cx, cy, r, 'TURN');
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r - 4, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy); ctx.rotate(clamp(s.bank, -0.7, 0.7));
  ctx.strokeStyle = '#e8eef6'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-r * 0.66, 0); ctx.lineTo(r * 0.66, 0);
  ctx.moveTo(0, -r * 0.3); ctx.lineTo(0, r * 0.3);
  ctx.stroke();
  ctx.fillStyle = PALETTE.paint;
  ctx.beginPath(); ctx.arc(0, 0, r * 0.13, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // Slip ball.
  const ballX = cx + clamp(Math.sin(s.bank) * 0.4, -0.5, 0.5) * r;
  ctx.strokeStyle = 'rgba(219,231,242,0.6)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy + r * 0.52, r * 0.34, 0.25, Math.PI - 0.25); ctx.stroke();
  ctx.fillStyle = '#0b101c';
  ctx.beginPath(); ctx.arc(ballX, cy + r * 0.66, r * 0.11, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#e8eef6'; ctx.stroke();
}

function bar(ctx, x, y, w, labelText, value, color, warn) {
  label(ctx, labelText, x, y + 5, 14, '#cfe0ee', 'left', 800);
  const bx = x + 52, bw = w - 52;
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath(); ctx.roundRect(bx, y - 8, bw, 15, 7); ctx.fill();
  ctx.fillStyle = warn ? PALETTE.hudRed : color;
  if (value > 0.5) {
    ctx.beginPath(); ctx.roundRect(bx, y - 8, bw * clamp(value / 100, 0, 1), 15, 7); ctx.fill();
  }
  label(ctx, `${Math.round(value)}`, bx + bw + 8, y + 5, 14, '#fff', 'left', 800);
}

export function drawMinimap(ctx, s, run, x, y, r) {
  panel(ctx, x - r - 8, y - r - 8, (r + 8) * 2, (r + 8) * 2 + 20, 14);
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = '#175d72';
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  const scale = r / 2900;
  // Island silhouette from the heightfield, coarse cells.
  for (let gx = -14; gx <= 14; gx++) {
    for (let gz = -14; gz <= 14; gz++) {
      const wx = gx * 200, wz = gz * 200;
      const h = terrainHeight(wx, wz);
      if (h < 2) continue;
      ctx.fillStyle = h > 420 ? '#8a7468' : h > 200 ? '#3f7d4a' : h > 40 ? '#5d9c59' : '#e8cf9a';
      ctx.fillRect(x + wx * scale - 100 * scale, y - wz * scale - 100 * scale,
                   205 * scale, 205 * scale);
    }
  }
  // Runway tick.
  ctx.save();
  ctx.translate(x + WORLD.runway.x * scale, y - WORLD.runway.z * scale);
  ctx.rotate(WORLD.runway.heading);
  ctx.fillStyle = '#f2f4f6';
  ctx.fillRect(-2.4, -WORLD.runway.length * scale / 2, 4.8, WORLD.runway.length * scale);
  ctx.restore();
  if (run?.mission.id === 'rings') {
    ringCourse.forEach((ring, i) => {
      ctx.strokeStyle = i < run.ringIndex ? 'rgba(141,255,176,0.8)'
        : i === run.ringIndex ? PALETTE.ringNext : 'rgba(127,231,255,0.8)';
      ctx.lineWidth = i === run.ringIndex ? 3 : 2;
      ctx.beginPath();
      ctx.arc(x + ring.x * scale, y - ring.z * scale, i === run.ringIndex ? 8 : 5.5, 0, Math.PI * 2);
      ctx.stroke();
    });
  }
  if (run?.mission.id === 'drop') {
    const t = run.targetPoint();
    ctx.strokeStyle = PALETTE.ringNext; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x + t.x * scale, y - t.z * scale, 9, 0, Math.PI * 2); ctx.stroke();
  }
  for (const place of places) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.arc(x + place.x * scale, y - place.z * scale, 2.4, 0, Math.PI * 2); ctx.fill();
  }
  // Aircraft arrow.
  ctx.save();
  ctx.translate(x + s.x * scale, y - s.z * scale);
  ctx.rotate(s.heading);
  ctx.fillStyle = '#ffcf3e';
  ctx.strokeStyle = '#7a4a00'; ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, -11); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,190,120,0.5)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  label(ctx, 'N', x, y - r + 16, 15, PALETTE.hudAmber, 'center', 800);
  label(ctx, 'SORA CAY', x, y + r + 24, 13, '#ffd9a0', 'center', 800);
}

// Guide arrow toward the current target, with range readout.
function drawGuide(ctx, s, run) {
  if (!run) return;
  const t = run.targetPoint();
  const bearing = Math.atan2(t.x - s.x, t.z - s.z);
  const rel = wrapAngle(bearing - s.heading);
  const dist = Math.hypot(t.x - s.x, t.z - s.z);
  const cx = W / 2, cy = 128;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rel);
  ctx.fillStyle = Math.abs(rel) < 0.12 ? PALETTE.hudGreen : PALETTE.ringNext;
  ctx.beginPath();
  ctx.moveTo(0, -20); ctx.lineTo(11, 8); ctx.lineTo(0, 2); ctx.lineTo(-11, 8);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  const range = dist >= 1000 ? `${(dist / 1000).toFixed(1)} km` : `${Math.round(dist)} m`;
  label(ctx, range, cx, cy + 34, 16, '#fff', 'center', 800);
}

// The full HUD for chase view; cockpit view reuses the cluster bigger.
export function drawHud(ctx, s, run, mode, time) {
  drawHeadingTape(ctx, s);
  drawGuide(ctx, s, run);
  drawTape(ctx, 22, knots(s.speed), 20, (v) => String(v), 'SPEED', 'KT',
           knots(stallSpeedNow(s)));
  drawTape(ctx, W - 118, feet(Math.max(0, s.y)), 500, (v) => v.toLocaleString('en-US'),
           'ALT', 'FT');
  drawMinimap(ctx, s, run, W - 252, 118, 82);

  // Objective + score banner, top-left.
  if (run) {
    panel(ctx, 22, 16, 378, 74, 12);
    label(ctx, run.mission.title.toUpperCase(), 40, 42, 15, PALETTE.hudAmber, 'left', 800);
    label(ctx, run.objective(), 40, 66, 16.5, '#ffffff', 'left', 650);
    const mm = String(Math.floor(run.time / 60)).padStart(2, '0');
    const ss = String(Math.floor(run.time % 60)).padStart(2, '0');
    label(ctx, `SCORE ${run.score}   ·   ${mm}:${ss}`, 40, 86, 14, PALETTE.hudCyan, 'left', 800);
  }

  // Instrument cluster along the bottom.
  const clusterY = mode === 'cockpit' ? H - 108 : H - 96;
  const r = mode === 'cockpit' ? 72 : 62;
  const cx0 = W / 2 - (mode === 'cockpit' ? 330 : 300);
  panel(ctx, cx0 - r - 18, clusterY - r - 14, (r * 2 + 26) * 5 - 8, r * 2 + 30, 16);
  drawAirspeed(ctx, cx0, clusterY, r, s);
  drawAttitude(ctx, cx0 + (r * 2 + 26), clusterY, r, s);
  drawAltimeter(ctx, cx0 + (r * 2 + 26) * 2, clusterY, r, s);
  drawTurnCoordinator(ctx, cx0 + (r * 2 + 26) * 3, clusterY, r, s);
  drawVsi(ctx, cx0 + (r * 2 + 26) * 4, clusterY, r, s);

  // Engine / airframe panel bottom-left.
  const px = 22, py = H - 168;
  panel(ctx, px, py, 252, 146, 14);
  label(ctx, 'KITEHAWK KH-3', px + 16, py + 26, 14, PALETTE.hudAmber, 'left', 800);
  bar(ctx, px + 16, py + 52, 196, 'THR', s.throttle * 100, '#ffb347', false);
  bar(ctx, px + 16, py + 82, 196, 'FUEL', s.fuel, '#3ddc74', s.fuel < 18);
  bar(ctx, px + 16, py + 112, 196, 'HULL', s.hull, '#7fe7ff', s.hull < 35);
  // Flap / gear lamps.
  const lamp = (x, text, on, color) => {
    ctx.fillStyle = on ? color : 'rgba(255,255,255,0.12)';
    ctx.beginPath(); ctx.roundRect(x, py + 122, 64, 20, 6); ctx.fill();
    label(ctx, text, x + 32, py + 137, 12.5, on ? '#10151f' : '#8fa4ba', 'center', 800);
  };
  lamp(px + 150, 'FLAPS', s.flaps, PALETTE.hudAmber);
  lamp(px + 16, s.gear ? 'GEAR ▼' : 'GEAR ▲', s.gear, PALETTE.hudGreen);
  label(ctx, `${s.gLoad.toFixed(1)} G`, px + 236, py + 26, 13, '#cfe0ee', 'right', 800);

  // Warnings, centre screen where they cannot be missed.
  const warnings = [];
  if (s.stalled) warnings.push(['STALL — nose down, add power', PALETTE.hudRed]);
  else if (!s.onGround && s.speed < stallSpeedNow(s) * 1.18) warnings.push(['SPEED LOW', PALETTE.hudAmber]);
  if (s.fuel <= 0 && !s.onGround) warnings.push(['ENGINE OUT — glide!', PALETTE.hudRed]);
  else if (s.fuel < 15) warnings.push(['FUEL LOW', PALETTE.hudAmber]);
  if (!s.gear && !s.onGround && s.y - Math.max(terrainHeight(s.x, s.z), 0) < 90 && s.vy < -1) {
    warnings.push(['GEAR UP — press G', PALETTE.hudAmber]);
  }
  warnings.slice(0, 2).forEach(([text, color], i) => {
    const flash = Math.sin(time * 7) > -0.35;
    if (!flash && color === PALETTE.hudRed) return;
    const w = ctx.measureText(text).width;
    panel(ctx, W / 2 - 190, 222 + i * 44, 380, 38, 10);
    label(ctx, text, W / 2, 247 + i * 44, 19, color, 'center', 800);
    void w;
  });

  // Transient mission message.
  if (run && run.message && run.time < run.messageUntil) {
    panel(ctx, W / 2 - 300, 164, 600, 42, 12);
    label(ctx, run.message, W / 2, 192, 19, '#ffffff', 'center', 750);
  }
  // Controls reminder, bottom-right, small.
  label(ctx, 'W/S throttle · ←→ bank · ↑↓ stick · F flaps · G gear · C camera · P pause',
        W - 22, H - 16, 13.5, 'rgba(230,240,250,0.75)', 'right', 600);
}
