// Title, briefing, pause and results screens, drawn over the live scene so
// the island is always behind the menus. Buttons report their rectangles
// back to main.js for mouse clicks; number keys and Enter work too.

import { VIEW, PALETTE, clamp } from './config.js';
import { MISSIONS } from './missions.js';
import { CONTROL_HELP } from './input.js';

const W = VIEW.width, H = VIEW.height;
const FONT = 'system-ui, "Segoe UI", sans-serif';

function text(ctx, str, x, y, size, color, align = 'center', weight = 700) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.fillText(str, x, y);
}

function shade(ctx, alpha = 0.42) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, `rgba(10,14,28,${alpha})`);
  g.addColorStop(0.55, `rgba(10,14,28,${alpha * 0.45})`);
  g.addColorStop(1, `rgba(10,14,28,${alpha + 0.18})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function card(ctx, x, y, w, h, selected, hover) {
  ctx.fillStyle = selected ? 'rgba(38,30,44,0.92)' : 'rgba(16,22,36,0.88)';
  ctx.strokeStyle = selected ? PALETTE.ringNext : hover ? 'rgba(255,210,62,0.7)' : 'rgba(255,190,120,0.35)';
  ctx.lineWidth = selected ? 3 : 1.6;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 16); ctx.fill(); ctx.stroke();
}

export function drawTitle(ctx, selected, time, best) {
  shade(ctx, 0.30);
  // Title block with a rescue-cross roundel.
  const cx = W / 2;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(cx, 108, 40, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = PALETTE.paint; ctx.lineWidth = 4; ctx.stroke();
  ctx.fillStyle = PALETTE.paint;
  ctx.fillRect(cx - 9, 82, 18, 52);
  ctx.fillRect(cx - 26, 99, 52, 18);
  ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 4;
  text(ctx, 'EMBER PEAK RESCUE', cx, 218, 74, '#ffffff', 'center', 900);
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  text(ctx, 'Dawn patrol over Sora Cay in the Kitehawk KH-3 — rings, a rescue drop, and a landing on fumes.',
       cx, 256, 20, '#ffe3ba', 'center', 600);
  text(ctx, 'CHOOSE YOUR SORTIE  ·  keys 1–3 or click, then Enter to fly', cx, 300, 15, PALETTE.hudCyan, 'center', 800);

  const buttons = [];
  const cardW = 372, cardH = 196, gap = 26;
  const x0 = cx - (cardW * 3 + gap * 2) / 2, y0 = 326;
  const icons = ['◎', '✚', '🛬'];
  MISSIONS.forEach((mission, i) => {
    const x = x0 + i * (cardW + gap);
    const bob = selected === i ? Math.sin(time * 3.2) * 3 : 0;
    card(ctx, x, y0 + bob, cardW, cardH, selected === i, false);
    text(ctx, icons[i], x + cardW / 2, y0 + bob + 58, 44,
         selected === i ? PALETTE.ringNext : '#9fb4c9', 'center', 800);
    text(ctx, mission.title.replace(/^Mission \d+ · /, ''), x + cardW / 2, y0 + bob + 102, 25, '#ffffff', 'center', 850);
    text(ctx, `MISSION ${i + 1}`, x + cardW / 2, y0 + bob + 128, 13.5, PALETTE.hudAmber, 'center', 800);
    wrapText(ctx, mission.goal, x + cardW / 2, y0 + bob + 156, cardW - 44, 17, '#cfe0ee');
    if (best[i]) {
      text(ctx, `BEST ${best[i].score} · GRADE ${best[i].grade}`, x + cardW / 2, y0 + bob + cardH - 16,
           14, PALETTE.hudGreen, 'center', 800);
    }
    buttons.push({ x, y: y0, w: cardW, h: cardH, action: `mission-${i}` });
  });

  // Fly button.
  const bw = 340, bh = 58, bx = cx - bw / 2, by = 556;
  const grad = ctx.createLinearGradient(0, by, 0, by + bh);
  grad.addColorStop(0, '#ff8c3a'); grad.addColorStop(1, PALETTE.paint);
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 14); ctx.fill();
  ctx.strokeStyle = '#ffd9a0'; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, '▶  BRIEFING & TAKE OFF', cx, by + 38, 22, '#ffffff', 'center', 900);
  buttons.push({ x: bx, y: by, w: bw, h: bh, action: 'fly' });

  text(ctx, 'W/S throttle · ← → bank · ↑ ↓ stick · A/D rudder · hold mouse to steer · Space brake · F flaps · G gear · B drop crate · C camera',
       cx, 664, 16, 'rgba(235,244,252,0.92)', 'center', 600);
  text(ctx, 'Stall speed rises in a bank. Flaps buy lift, gear must be down to land, full throttle drinks fuel. Touch down on Ember Strip to refuel and patch up.',
       cx, 692, 15, 'rgba(255,217,160,0.9)', 'center', 600);
  return buttons;
}

function wrapText(ctx, str, cx, y, maxWidth, size, color) {
  ctx.font = `600 ${size}px ${FONT}`;
  const words = str.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    if (ctx.measureText(`${line} ${word}`).width > maxWidth && line) {
      lines.push(line); line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  lines.forEach((l, i) => text(ctx, l, cx, y + i * (size + 5), size, color, 'center', 600));
  return lines.length;
}

export function drawBriefing(ctx, mission, time) {
  shade(ctx, 0.52);
  const w = 780, h = 520, x = W / 2 - w / 2, y = H / 2 - h / 2;
  card(ctx, x, y, w, h, true, false);
  text(ctx, mission.title, W / 2, y + 66, 36, '#ffffff', 'center', 900);
  ctx.fillStyle = PALETTE.paint;
  ctx.fillRect(W / 2 - 90, y + 84, 180, 4);
  mission.brief.forEach((line, i) => {
    text(ctx, line, W / 2, y + 132 + i * 31, 20, '#e6eef6', 'center', 600);
  });
  const helpY = y + 132 + mission.brief.length * 31 + 26;
  text(ctx, 'CONTROLS', W / 2, helpY, 14, PALETTE.hudCyan, 'center', 800);
  const colW = 340;
  CONTROL_HELP.forEach(([key, what], i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const hx = W / 2 - colW + col * colW + 20;
    text(ctx, key, hx, helpY + 30 + row * 25, 15.5, PALETTE.hudAmber, 'left', 800);
    text(ctx, what, hx + 128, helpY + 30 + row * 25, 15.5, '#cfe0ee', 'left', 600);
  });
  const pulse = 0.75 + Math.sin(time * 4) * 0.25;
  ctx.globalAlpha = pulse;
  text(ctx, 'Press ENTER or click to fly  ·  Esc for title', W / 2, y + h - 30, 19, PALETTE.ringNext, 'center', 850);
  ctx.globalAlpha = 1;
  return [{ x: 0, y: 0, w: W, h: H, action: 'fly-now' }];
}

export function drawPause(ctx) {
  shade(ctx, 0.55);
  const w = 460, h = 330, x = W / 2 - w / 2, y = H / 2 - h / 2;
  card(ctx, x, y, w, h, true, false);
  text(ctx, 'PAUSED', W / 2, y + 72, 44, '#ffffff', 'center', 900);
  text(ctx, 'The dawn waits for no pilot. Well — just this once.', W / 2, y + 108, 16, '#cfe0ee', 'center', 600);
  const rows = [
    ['P / Esc', 'resume'],
    ['R', 'restart mission'],
    ['C', 'chase / cockpit camera'],
    ['M', 'mute'],
    ['Q', 'quit to title'],
  ];
  rows.forEach(([key, what], i) => {
    text(ctx, key, W / 2 - 130, y + 156 + i * 34, 18, PALETTE.hudAmber, 'left', 800);
    text(ctx, what, W / 2 - 10, y + 156 + i * 34, 18, '#e6eef6', 'left', 600);
  });
  return [{ x: 0, y: 0, w: W, h: H, action: 'resume' }];
}

export function drawResults(ctx, run, s, time) {
  shade(ctx, 0.5);
  const w = 700, h = 540, x = W / 2 - w / 2, y = H / 2 - h / 2;
  card(ctx, x, y, w, h, run.success, false);
  text(ctx, run.success ? 'SORTIE COMPLETE' : 'SORTIE OVER', W / 2, y + 70, 42,
       run.success ? PALETTE.hudGreen : PALETTE.hudRed, 'center', 900);
  text(ctx, run.mission.title, W / 2, y + 106, 19, PALETTE.hudAmber, 'center', 800);
  if (!run.success) wrapText(ctx, run.failReason, W / 2, y + 148, w - 120, 19, '#e6eef6');

  const rows = [];
  if (run.mission.id === 'rings') {
    rows.push([`Rings threaded`, `${run.ringIndex} / 8`]);
    rows.push([`Dead-centre passes`, String(run.ringsHit.filter((r) => r.centred).length)]);
  }
  if (run.mission.id === 'drop') {
    rows.push(['Crate drop', run.dropScore === null ? 'never dropped' : `+${run.dropScore}`]);
  }
  if (run.breakdown) {
    rows.push(['Landing softness', `+${run.breakdown.landingBonus}`]);
    rows.push(['Fuel remaining', `${Math.round(s.fuel)}%  ·  +${run.breakdown.fuelBonus}`]);
    rows.push(['Hull intact', `${Math.round(s.hull)}%  ·  +${run.breakdown.hullBonus}`]);
    rows.push(['Time bonus', `+${run.breakdown.timeBonus}`]);
  }
  const mm = String(Math.floor(run.time / 60)).padStart(2, '0');
  const ss = String(Math.floor(run.time % 60)).padStart(2, '0');
  rows.push(['Sortie time', `${mm}:${ss}`]);
  rows.forEach(([k, v], i) => {
    const ry = y + 196 + i * 36;
    text(ctx, k, x + 90, ry, 19, '#cfe0ee', 'left', 650);
    text(ctx, v, x + w - 90, ry, 19, '#ffffff', 'right', 800);
    ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x + 90, ry + 12); ctx.lineTo(x + w - 90, ry + 12); ctx.stroke();
  });

  const scoreY = y + 196 + rows.length * 36 + 34;
  text(ctx, 'SCORE', W / 2 - 130, scoreY, 17, PALETTE.hudCyan, 'center', 800);
  text(ctx, String(run.score), W / 2 - 130, scoreY + 52, 52, '#ffffff', 'center', 900);
  // Grade stamp, rotated like ink on a logbook.
  ctx.save();
  ctx.translate(W / 2 + 150, scoreY + 14);
  ctx.rotate(-0.14 + Math.sin(time * 1.4) * 0.012);
  ctx.strokeStyle = run.success ? PALETTE.hudGreen : '#8fa4ba';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.roundRect(-52, -52, 104, 104, 14); ctx.stroke();
  text(ctx, run.grade(), 0, 34, 76, run.success ? PALETTE.hudGreen : '#8fa4ba', 'center', 900);
  ctx.restore();
  text(ctx, 'GRADE', W / 2 + 150, scoreY + 92, 14, PALETTE.hudCyan, 'center', 800);

  const pulse = 0.75 + Math.sin(time * 4) * 0.25;
  ctx.globalAlpha = pulse;
  text(ctx, 'ENTER fly again  ·  N next mission  ·  Esc title', W / 2, y + h - 28, 18,
       PALETTE.ringNext, 'center', 850);
  ctx.globalAlpha = 1;
  return [{ x: 0, y: 0, w: W, h: H, action: 'again' }];
}

export function drawCrashBanner(ctx, s, run) {
  if (!s.crashed || run.finished) return;
  const alpha = clamp(0.85, 0, 1);
  ctx.globalAlpha = alpha;
  text(ctx, s.splash > 0 ? 'DITCHED!' : 'CRASHED!', W / 2, 240, 54, PALETTE.hudRed, 'center', 900);
  ctx.globalAlpha = 1;
}
