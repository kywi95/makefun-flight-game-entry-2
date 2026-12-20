// The Kitehawk KH-3 drawn in canvas paths: a high-wing rescue monoplane
// in ember orange and cream, seen from the chase camera (rear three-quarter)
// and from the pilot's seat (nose, cowling and prop arc). Bank, pitch, gear,
// flaps, nav lights and exhaust all answer the flight state.

import { PALETTE, clamp, lerp } from './config.js';

function roundedPath(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    const [x, y] = pts[i], [nx, ny] = pts[(i + 1) % pts.length];
    ctx.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
  }
  ctx.closePath();
}

// Chase view. (cx, cy) is the aircraft centre, `scale` its wingspan in px,
// `time` drives prop blur, beacon and exhaust. State fields: bank, pitch,
// gear, flaps, throttle, speed, stalled, crashed, propAngle, hull.
export function drawAircraftChase(ctx, cx, cy, scale, s, time) {
  const u = scale / 100;                       // 1 unit = 1% of wingspan
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(s.bank * 0.82);                   // camera lags the roll a touch
  const squash = 1 - Math.abs(s.pitch) * 0.24; // nose up/down foreshortens
  ctx.scale(1, squash);
  const bob = Math.sin(time * 2.1) * 1.6 * u + (s.stalled ? Math.sin(time * 31) * 2.4 * u : 0);
  ctx.translate(0, bob);

  const wingY = -9 * u, flex = clamp(s.gLoad - 1, -0.4, 1.4) * 3.2 * u;
  const tipY = wingY - 7 * u - flex;           // dihedral + wing flex under G

  // Propeller blur disc around the nose, ahead of everything.
  const propR = 21 * u;
  const propGrad = ctx.createRadialGradient(0, -4 * u, propR * 0.15, 0, -4 * u, propR);
  const blurAlpha = 0.10 + s.throttle * 0.16;
  propGrad.addColorStop(0, 'rgba(40,36,34,0)');
  propGrad.addColorStop(0.78, `rgba(40,36,34,${blurAlpha})`);
  propGrad.addColorStop(0.97, `rgba(40,36,34,${blurAlpha + 0.13})`);
  propGrad.addColorStop(1, 'rgba(40,36,34,0)');
  ctx.fillStyle = propGrad;
  ctx.beginPath(); ctx.ellipse(0, -4 * u, propR, propR * 0.94, 0, 0, Math.PI * 2); ctx.fill();
  // Two ghost blades sweeping the disc.
  ctx.strokeStyle = `rgba(30,28,28,${0.20 + s.throttle * 0.25})`;
  ctx.lineWidth = 2.6 * u; ctx.lineCap = 'round';
  for (let i = 0; i < 2; i++) {
    const a = s.propAngle + i * Math.PI;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * propR * 0.18, -4 * u + Math.sin(a) * propR * 0.17);
    ctx.lineTo(Math.cos(a) * propR * 0.96, -4 * u + Math.sin(a) * propR * 0.9);
    ctx.stroke();
  }

  // Main wing: cream top, ember tips, teal cheatline, aileron hints.
  const wing = [[-50, tipY / u], [-46, tipY / u - 3.4], [-8, wingY / u - 4.6],
                [8, wingY / u - 4.6], [46, tipY / u - 3.4], [50, tipY / u],
                [44, tipY / u + 3.6], [8, wingY / u + 4.4], [-8, wingY / u + 4.4], [-44, tipY / u + 3.6]];
  roundedPath(ctx, wing.map(([x, y]) => [x * u, y * u]));
  const wingGrad = ctx.createLinearGradient(0, wingY - 6 * u, 0, wingY + 6 * u);
  wingGrad.addColorStop(0, '#fff8e8'); wingGrad.addColorStop(0.55, PALETTE.cream);
  wingGrad.addColorStop(1, '#e3cfa8');
  ctx.fillStyle = wingGrad; ctx.fill();
  ctx.strokeStyle = 'rgba(90,60,40,0.45)'; ctx.lineWidth = 1.1 * u; ctx.stroke();
  for (const side of [-1, 1]) {                // ember wingtips + roundels
    ctx.save();
    roundedPath(ctx, wing.map(([x, y]) => [x * u, y * u])); ctx.clip();
    ctx.fillStyle = PALETTE.paint;
    ctx.fillRect(side > 0 ? 36 * u : -52 * u, wingY - 14 * u, 16 * u, 26 * u);
    ctx.fillStyle = PALETTE.teal;
    ctx.fillRect(side > 0 ? 33.5 * u : -36 * u, wingY - 14 * u, 2.5 * u, 26 * u);
    ctx.beginPath();
    ctx.arc(side * 26 * u, wingY - 0.5 * u, 4.6 * u, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.teal; ctx.fill();
    ctx.beginPath();
    ctx.arc(side * 26 * u, wingY - 0.5 * u, 2.5 * u, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.paint; ctx.fill();
    ctx.restore();
  }
  // Flaps droop behind the trailing edge.
  if (s.flaps) {
    ctx.fillStyle = '#d9c096';
    for (const side of [-1, 1]) {
      roundedPath(ctx, [[side * 9 * u, (wingY / u + 4.2) * u], [side * 30 * u, (tipY / u + 4.6) * u],
                        [side * 30 * u, (tipY / u + 8.4) * u], [side * 9 * u, (wingY / u + 8.6) * u]]);
      ctx.fill(); ctx.stroke();
    }
  }
  // Wing struts down to the fuselage.
  ctx.strokeStyle = '#8a6f52'; ctx.lineWidth = 1.7 * u;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 21 * u, wingY + 2.5 * u);
    ctx.lineTo(side * 5.5 * u, 11 * u);
    ctx.stroke();
  }

  // Fuselage: tapered body from tail (near camera, low) to nose (far, high).
  const body = [[-6.4, 15], [-7.6, 2], [-6.8, -9], [-3.6, -17], [0, -19.5],
                [3.6, -17], [6.8, -9], [7.6, 2], [6.4, 15], [3.2, 19], [-3.2, 19]];
  roundedPath(ctx, body.map(([x, y]) => [x * u, y * u]));
  const bodyGrad = ctx.createLinearGradient(-8 * u, 0, 8 * u, 0);
  bodyGrad.addColorStop(0, PALETTE.paintDark);
  bodyGrad.addColorStop(0.32, PALETTE.paint);
  bodyGrad.addColorStop(0.52, '#ff7a3c');
  bodyGrad.addColorStop(0.75, PALETTE.paint);
  bodyGrad.addColorStop(1, PALETTE.paintDark);
  ctx.fillStyle = bodyGrad; ctx.fill();
  ctx.strokeStyle = 'rgba(80,30,10,0.5)'; ctx.lineWidth = 1.1 * u; ctx.stroke();
  // Cream cheatline + rescue cross on the flank.
  ctx.save();
  roundedPath(ctx, body.map(([x, y]) => [x * u, y * u])); ctx.clip();
  ctx.fillStyle = PALETTE.cream;
  ctx.fillRect(-9 * u, 5.5 * u, 18 * u, 3.4 * u);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(0, 12.6 * u, 4.4 * u, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = PALETTE.paint;
  ctx.fillRect(-1.15 * u, 9.5 * u, 2.3 * u, 6.2 * u);
  ctx.fillRect(-3.1 * u, 11.45 * u, 6.2 * u, 2.3 * u);
  // Panel lines and rivet rows.
  ctx.strokeStyle = 'rgba(90,35,15,0.35)'; ctx.lineWidth = 0.7 * u;
  for (const y of [-12, -2, 8]) {
    ctx.beginPath(); ctx.moveTo(-8 * u, y * u); ctx.quadraticCurveTo(0, (y + 2.2) * u, 8 * u, y * u); ctx.stroke();
  }
  ctx.restore();

  // Cabin glass with dawn reflection and a pilot silhouette.
  const cabin = [[-5.6, -6], [-4.6, -14.5], [0, -16.6], [4.6, -14.5], [5.6, -6], [3.4, -3.4], [-3.4, -3.4]];
  roundedPath(ctx, cabin.map(([x, y]) => [x * u, y * u]));
  const glassGrad = ctx.createLinearGradient(-6 * u, -16 * u, 6 * u, -3 * u);
  glassGrad.addColorStop(0, '#eaf7ff'); glassGrad.addColorStop(0.45, PALETTE.glass);
  glassGrad.addColorStop(1, '#5d93ad');
  ctx.fillStyle = glassGrad; ctx.fill();
  ctx.strokeStyle = 'rgba(30,50,66,0.65)'; ctx.lineWidth = 1 * u; ctx.stroke();
  ctx.fillStyle = 'rgba(23,32,46,0.78)';       // pilot head + shoulders
  ctx.beginPath(); ctx.arc(0, -8.6 * u, 2.5 * u, 0, Math.PI * 2); ctx.fill();
  roundedPath(ctx, [[-3.6 * u, -3.6 * u], [-3 * u, -7 * u], [3 * u, -7 * u], [3.6 * u, -3.6 * u]]);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.5 * u;
  ctx.beginPath(); ctx.moveTo(-4.4 * u, -14 * u); ctx.lineTo(-1.4 * u, -5.4 * u); ctx.stroke();

  // Tail: fin with stripes and registration, tailplane with ember tips.
  const tailY = 17 * u;
  roundedPath(ctx, [[-23 * u, tailY + 1 * u], [-8 * u, tailY - 2.4 * u], [8 * u, tailY - 2.4 * u],
                    [23 * u, tailY + 1 * u], [20 * u, tailY + 4.6 * u], [-20 * u, tailY + 4.6 * u]]);
  ctx.fillStyle = PALETTE.cream; ctx.fill(); ctx.stroke();
  ctx.fillStyle = PALETTE.paint;
  ctx.fillRect(-23 * u, tailY - 1 * u, 6.5 * u, 6 * u);
  ctx.fillRect(16.5 * u, tailY - 1 * u, 6.5 * u, 6 * u);
  const fin = [[-1.6, 18], [-1.2, 2], [1.8, -3.5], [4.6, 1], [4.2, 18]];
  roundedPath(ctx, fin.map(([x, y]) => [x * u, y * u]));
  ctx.fillStyle = PALETTE.paint; ctx.fill();
  ctx.save();
  roundedPath(ctx, fin.map(([x, y]) => [x * u, y * u])); ctx.clip();
  ctx.fillStyle = PALETTE.cream; ctx.fillRect(-3 * u, 4.5 * u, 10 * u, 2.6 * u);
  ctx.fillStyle = PALETTE.teal; ctx.fillRect(-3 * u, 7.8 * u, 10 * u, 1.8 * u);
  ctx.restore();
  ctx.fillStyle = '#fff';
  ctx.font = `bold ${3.6 * u}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('KH-3', 1.4 * u, 14.6 * u);

  // Landing gear: legs, spats and wheels when down; belly pod for the crate.
  if (s.gear) {
    for (const side of [-1, 1]) {
      ctx.strokeStyle = '#3c4654'; ctx.lineWidth = 2.1 * u;
      ctx.beginPath(); ctx.moveTo(side * 5 * u, 13 * u); ctx.lineTo(side * 10.5 * u, 23 * u); ctx.stroke();
      ctx.fillStyle = PALETTE.paint;
      roundedPath(ctx, [[side * 7.6 * u, 21 * u], [side * 13.4 * u, 21 * u],
                        [side * 13.8 * u, 26.5 * u], [side * 7.2 * u, 26.5 * u]]);
      ctx.fill();
      ctx.fillStyle = '#22262e';
      ctx.beginPath(); ctx.ellipse(side * 10.5 * u, 26.8 * u, 3.1 * u, 2.2 * u, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#cfd6de';
      ctx.beginPath(); ctx.arc(side * 10.5 * u, 26.8 * u, 1.15 * u, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#22262e';
    ctx.beginPath(); ctx.ellipse(0, 24.5 * u, 1.9 * u, 1.5 * u, 0, 0, Math.PI * 2); ctx.fill();
  }
  if (s.crateAboard) {
    ctx.fillStyle = '#8a6a3f';
    roundedPath(ctx, [[-4.6 * u, 18.5 * u], [4.6 * u, 18.5 * u], [3.8 * u, 24 * u], [-3.8 * u, 24 * u]]);
    ctx.fill();
    ctx.strokeStyle = '#5f4726'; ctx.lineWidth = 1 * u; ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(0, 21.2 * u, 2.1 * u, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PALETTE.paint;
    ctx.fillRect(-0.55 * u, 19.7 * u, 1.1 * u, 3 * u);
    ctx.fillRect(-1.5 * u, 20.65 * u, 3 * u, 1.1 * u);
  }

  // Nav lights: port red, starboard green, white tail strobe, red beacon.
  const blink = (time % 1.1) < 0.09;
  glowDot(ctx, -49 * u, tipY + 1 * u, 2.2 * u, '#ff3b30');
  glowDot(ctx, 49 * u, tipY + 1 * u, 2.2 * u, '#2ee66b');
  if (blink) glowDot(ctx, 0, tailY + 4.4 * u, 3 * u, '#ffffff');
  const beacon = 0.35 + 0.65 * Math.max(0, Math.sin(time * 4.4));
  glowDot(ctx, 0, -19.8 * u, 2.4 * u, `rgba(255,60,40,${beacon})`);

  // Exhaust puffs at high throttle; smoke when the hull is hurt.
  if (s.throttle > 0.72 && !s.crashed) {
    for (let i = 0; i < 3; i++) {
      const t = (time * 2.6 + i / 3) % 1;
      ctx.fillStyle = `rgba(240,238,235,${0.30 * (1 - t)})`;
      ctx.beginPath();
      ctx.arc((i % 2 ? 4.6 : -4.6) * u, (17 + t * 15) * u, (1.6 + t * 3.4) * u, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (s.hull < 45 && !s.crashed) {
    for (let i = 0; i < 4; i++) {
      const t = (time * 1.7 + i / 4) % 1;
      ctx.fillStyle = `rgba(52,48,50,${0.42 * (1 - t)})`;
      ctx.beginPath();
      ctx.arc(Math.sin(t * 9 + i) * 3 * u, (-13 + t * 30) * u, (2.4 + t * 5) * u, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function glowDot(ctx, x, y, r, color) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3.2);
  g.addColorStop(0, color);
  g.addColorStop(0.35, color);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r * 3.2, 0, Math.PI * 2); ctx.fill();
}

// Cockpit view dressing: glareshield, windshield posts, nose and prop arc.
// hud.js draws the instruments onto the panel this leaves at the bottom.
export function drawCockpitFrame(ctx, W, H, s, time) {
  // Nose cowling and spinner ahead of the panel.
  const noseY = H * 0.66 + s.pitch * H * 0.10;
  const cowling = ctx.createLinearGradient(0, noseY - 90, 0, noseY + 130);
  cowling.addColorStop(0, '#ff7a3c'); cowling.addColorStop(0.5, PALETTE.paint);
  cowling.addColorStop(1, PALETTE.paintDark);
  ctx.fillStyle = cowling;
  ctx.beginPath();
  ctx.moveTo(W * 0.40, H);
  ctx.quadraticCurveTo(W * 0.435, noseY + 40, W * 0.472, noseY - 26);
  ctx.quadraticCurveTo(W * 0.5, noseY - 44, W * 0.528, noseY - 26);
  ctx.quadraticCurveTo(W * 0.565, noseY + 40, W * 0.60, H);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = PALETTE.cream;
  ctx.beginPath();
  ctx.ellipse(W * 0.5, noseY - 30, 17, 12, 0, 0, Math.PI * 2); ctx.fill();
  // Prop arc shimmer.
  ctx.strokeStyle = `rgba(35,32,30,${0.16 + s.throttle * 0.2})`;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.ellipse(W * 0.5, noseY - 30, 215, 205, 0, Math.PI * 0.08, Math.PI * 0.92);
  ctx.stroke();
  ctx.strokeStyle = `rgba(35,32,30,${0.10 + s.throttle * 0.14})`;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(W * 0.5, noseY - 30, 205, 196, 0, Math.PI * 1.1, Math.PI * 1.9);
  ctx.stroke();
  // Windshield posts and header.
  ctx.fillStyle = '#232a36';
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(W * 0.16, 0); ctx.lineTo(W * 0.335, H * 0.60);
  ctx.lineTo(W * 0.30, H * 0.66); ctx.lineTo(0, H * 0.30); ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(W, 0); ctx.lineTo(W * 0.84, 0); ctx.lineTo(W * 0.665, H * 0.60);
  ctx.lineTo(W * 0.70, H * 0.66); ctx.lineTo(W, H * 0.30); ctx.closePath(); ctx.fill();
  ctx.fillRect(0, 0, W, 34);
  ctx.fillStyle = PALETTE.paint;
  ctx.fillRect(0, 34, W, 5);
  // Glareshield over the instrument panel.
  const shield = ctx.createLinearGradient(0, H * 0.60, 0, H * 0.72);
  shield.addColorStop(0, '#2c3442'); shield.addColorStop(1, '#171d28');
  ctx.fillStyle = shield;
  ctx.beginPath();
  ctx.moveTo(0, H);
  ctx.lineTo(0, H * 0.74);
  ctx.quadraticCurveTo(W * 0.5, H * 0.585, W, H * 0.74);
  ctx.lineTo(W, H);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,170,90,0.35)'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, H * 0.74);
  ctx.quadraticCurveTo(W * 0.5, H * 0.585, W, H * 0.74);
  ctx.stroke();
  // Compass card bobbing on the glareshield centre.
  const cx = W * 0.5, cy = H * 0.635;
  ctx.fillStyle = '#10151f';
  ctx.beginPath(); ctx.arc(cx, cy, 30, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#8a94a6'; ctx.lineWidth = 2; ctx.stroke();
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, 27, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy); ctx.rotate(-s.heading);
  ctx.fillStyle = '#e8eef6'; ctx.font = 'bold 15px system-ui, sans-serif'; ctx.textAlign = 'center';
  const cards = ['N', 'E', 'S', 'W'];
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2;
    ctx.fillText(cards[i], Math.sin(a) * 18, -Math.cos(a) * 18 + 5);
  }
  ctx.restore();
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.beginPath();
  ctx.moveTo(cx - 6, cy - 34); ctx.lineTo(cx + 6, cy - 34); ctx.lineTo(cx, cy - 25);
  ctx.closePath(); ctx.fill();
  void time; void lerp;
}
