// Ember Peak Rescue — game loop and state machine.
// Title (live scene behind) → briefing → flying → results, with pause,
// restart, two cameras and synthesized sound. Screenshots come from
// shots.js poses rendered through this same loop with a frozen clock.

import { Input } from './input.js';
import { newFlightState, stepFlight, serviceOnStrip } from './physics.js';
import { MISSIONS, MissionRun } from './missions.js';
import { drawScene } from './render.js';
import { drawHud } from './hud.js';
import { drawTitle, drawBriefing, drawPause, drawResults, drawCrashBanner } from './screens.js';
import { SoundBank } from './audio.js';
import { shotScene } from './shots.js';
import { clamp } from './config.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = new Input(canvas);
const sound = new SoundBank();

const params = new URLSearchParams(location.search);
const shot = params.get('shot');

const game = {
  screen: 'title',           // title | briefing | flying | paused | results
  selected: 0,
  state: null,
  run: null,
  camera: 'chase',
  time: 0,
  buttons: [],
  best: loadBest(),
  endTimer: 0,
  stallHornAt: 0,
};

function loadBest() {
  try { return JSON.parse(localStorage.getItem('ember-peak-best') ?? '[]'); }
  catch { return []; }
}
function saveBest() {
  try { localStorage.setItem('ember-peak-best', JSON.stringify(game.best)); } catch { /* private mode */ }
}

// Attract mode behind the title: a gentle circuit of the bay.
function titleFlight(t) {
  const a = t * 0.045 + 2.2;
  const s = newFlightState({
    x: Math.cos(a) * 1650, z: Math.sin(a) * 1650 - 250, y: 340 + Math.sin(t * 0.21) * 46,
    heading: Math.atan2(-Math.sin(a), Math.cos(a)) + Math.PI, speed: 58, throttle: 0.68, fuel: 82,
  });
  s.bank = 0.34; s.pitch = Math.sin(t * 0.21 + 1.2) * 0.05; s.vy = Math.cos(t * 0.21) * 3;
  s.gear = false; s.hull = 100; s.gLoad = 1.18;
  s.propAngle = t * 38 % (Math.PI * 2);
  return s;
}

function startMission(index) {
  game.selected = index;
  const mission = MISSIONS[index];
  game.state = newFlightState(mission.start());
  game.state.crateAboard = mission.id === 'drop';
  game.run = new MissionRun(mission);
  game.run.say(mission.id === 'rings'
    ? 'Throttle up (W), rotate at 55 kt, then chase the gold ring'
    : mission.id === 'drop'
      ? 'Turtle Beach is south-east — follow the arrow, drop with B'
      : 'Ember Strip is south-west — glide home, watch the gauge', 6);
  game.screen = 'flying';
  game.endTimer = 0;
}

function toBriefing(index) {
  game.selected = index;
  game.screen = 'briefing';
  sound.ensure(); sound.click();
}

function handleButtons() {
  if (!input.clicked) return;
  const { x, y } = input.clicked;
  for (const b of game.buttons) {
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
      sound.ensure();
      if (b.action.startsWith('mission-')) {
        const i = Number(b.action.slice(8));
        if (game.selected === i) toBriefing(i); else { game.selected = i; sound.click(); }
      } else if (b.action === 'fly') toBriefing(game.selected);
      else if (b.action === 'fly-now') startMission(game.selected);
      else if (b.action === 'resume') game.screen = 'flying';
      else if (b.action === 'again') startMission(game.selected);
      return;
    }
  }
}

function updateFlying(dt) {
  const s = game.state, run = game.run;
  if (input.hit('f')) { s.flaps = !s.flaps; run.say(s.flaps ? 'Flaps down — slower stall, more drag' : 'Flaps up', 1.8); }
  if (input.hit('g')) { s.gear = !s.gear; run.say(s.gear ? 'Gear down ▼' : 'Gear up ▲', 1.8); }
  if (input.hit('c')) game.camera = game.camera === 'chase' ? 'cockpit' : 'chase';
  if (input.hit('b') && run.dropCrate(s)) {
    s.crateAboard = false;
    sound.crateAway();
  }
  const events = stepFlight(s, input.controls(), dt);
  if (serviceOnStrip(s, dt) && (s.fuel < 99 || s.hull < 99)) {
    run.say('Refuelling and patching up…', 1.2);
  }
  run.update(s, dt, events);
  for (const e of events) {
    if (e === 'ring') sound.ring(false);
    if (e === 'ring-centre') sound.ring(true);
    if (e === 'touchdown') sound.touchdown(s.touchdown.sink > 4);
    if (e === 'crash') sound.crash();
    if (e === 'splash') sound.splash();
    if (e === 'crate-landed') sound.ring(true);
    if (e === 'stall-start') sound.stallHorn();
  }
  if (s.stalled && game.time - game.stallHornAt > 0.85) {
    game.stallHornAt = game.time;
    sound.stallHorn();
  }
  sound.update(s, true);
  if (run.finished) {
    game.endTimer += dt;
    if (game.endTimer > 1.6) {
      game.screen = 'results';
      if (run.success) {
        sound.success();
        const prev = game.best[game.selected];
        if (!prev || run.score > prev.score) {
          game.best[game.selected] = { score: run.score, grade: run.grade() };
          saveBest();
        }
      } else sound.fail();
    }
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - (frame.last ?? now)) / 1000, 0, 0.05);
  frame.last = now;
  game.time += dt;
  const t = game.time;

  if (input.hit('m')) { sound.ensure(); sound.setMuted(!sound.muted); }
  handleButtons();

  if (game.screen === 'title') {
    if (input.hit('1')) game.selected = 0;
    if (input.hit('2')) game.selected = 1;
    if (input.hit('3')) game.selected = 2;
    if (input.hit('arrowleft')) game.selected = (game.selected + 2) % 3;
    if (input.hit('arrowright')) game.selected = (game.selected + 1) % 3;
    if (input.hit('enter', ' ')) toBriefing(game.selected);
    const s = titleFlight(t);
    drawScene(ctx, s, { mode: 'chase', run: null, time: t });
    game.buttons = drawTitle(ctx, game.selected, t, game.best);
    sound.update(s, false);
  } else if (game.screen === 'briefing') {
    const s = titleFlight(t);
    drawScene(ctx, s, { mode: 'chase', run: null, time: t });
    game.buttons = drawBriefing(ctx, MISSIONS[game.selected], t);
    if (input.hit('enter', ' ')) startMission(game.selected);
    if (input.hit('escape')) game.screen = 'title';
  } else if (game.screen === 'flying' || game.screen === 'paused' || game.screen === 'results') {
    if (game.screen === 'flying') {
      if (input.hit('p', 'escape')) game.screen = 'paused';
      else if (input.hit('r')) startMission(game.selected);
      else updateFlying(dt);
    } else if (game.screen === 'paused') {
      if (input.hit('p', 'escape')) game.screen = 'flying';
      if (input.hit('r')) startMission(game.selected);
      if (input.hit('c')) game.camera = game.camera === 'chase' ? 'cockpit' : 'chase';
      if (input.hit('q')) game.screen = 'title';
    } else if (game.screen === 'results') {
      if (input.hit('enter', 'r')) startMission(game.selected);
      if (input.hit('n')) toBriefing((game.selected + 1) % 3);
      if (input.hit('escape')) game.screen = 'title';
    }
    const s = game.state;
    s.propAngle = (s.propAngle + dt * (4 + s.throttle * 40)) % (Math.PI * 2);
    drawScene(ctx, s, { mode: game.camera, run: game.run, time: t });
    drawHud(ctx, s, game.run, game.camera, t);
    drawCrashBanner(ctx, s, game.run);
    if (game.screen === 'paused') game.buttons = drawPause(ctx);
    else if (game.screen === 'results') game.buttons = drawResults(ctx, game.run, s, t);
    else game.buttons = [];
    if (game.screen !== 'flying') sound.update(s, false);
  }
  input.endFrame();
}

if (shot) {
  // Frozen deterministic pose for screenshots; same render path as play.
  const scene = shotScene(shot);
  scene.state.propAngle = 0.7;
  scene.state.crateAboard = scene.run?.mission.id === 'drop';
  const renderShot = () => {
    drawScene(ctx, scene.state, { mode: scene.mode, run: scene.run, time: scene.time });
    if (scene.screen === 'title') drawTitle(ctx, 0, scene.time, []);
    else drawHud(ctx, scene.state, scene.run, scene.mode, scene.time);
  };
  renderShot();
  requestAnimationFrame(renderShot);
} else {
  requestAnimationFrame(frame);
}
