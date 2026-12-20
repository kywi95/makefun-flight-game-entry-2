// Keyboard + mouse controls. Keys are tracked as a set; mouse steering is
// hold-and-move relative to where you grabbed, so it never fights the keys.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set();       // one-frame edge triggers
    this.mouseSteer = null;         // {x, y} grab point while held
    this.mouseDelta = { x: 0, y: 0 };
    this.clicked = null;            // last click position, for menus
    canvas.tabIndex = 0;
    addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (!this.keys.has(k)) this.pressed.add(k);
      this.keys.add(k);
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    canvas.addEventListener('mousedown', (e) => {
      const p = this.toGame(canvas, e);
      this.mouseSteer = p; this.mouseDelta = { x: 0, y: 0 };
      this.clicked = p;
    });
    addEventListener('mousemove', (e) => {
      if (!this.mouseSteer) return;
      const p = this.toGame(canvas, e);
      this.mouseDelta = { x: p.x - this.mouseSteer.x, y: p.y - this.mouseSteer.y };
    });
    addEventListener('mouseup', () => { this.mouseSteer = null; this.mouseDelta = { x: 0, y: 0 }; });
    canvas.addEventListener('wheel', (e) => {
      this.wheel = (this.wheel ?? 0) - Math.sign(e.deltaY);
      e.preventDefault();
    }, { passive: false });
  }

  toGame(canvas, e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * canvas.width,
             y: (e.clientY - r.top) / r.height * canvas.height };
  }

  down(...names) { return names.some((n) => this.keys.has(n)); }
  hit(...names) { return names.some((n) => this.pressed.has(n)); }
  endFrame() { this.pressed.clear(); this.clicked = null; this.wheel = 0; }

  // The control vector physics.js consumes.
  controls() {
    const mouseBank = this.mouseSteer ? clampNum(this.mouseDelta.x / 190, -1, 1) : 0;
    const mousePitch = this.mouseSteer ? clampNum(-this.mouseDelta.y / 170, -1, 1) : 0;
    return {
      throttleDelta: (this.down('w') ? 1 : 0) - (this.down('s') ? 1 : 0)
        + clampNum(this.wheel ?? 0, -1, 1) * 0.9,
      pitchInput: clampNum((this.down('arrowdown') ? 1 : 0) - (this.down('arrowup') ? 1 : 0) + mousePitch, -1, 1),
      bankInput: clampNum((this.down('arrowright') ? 1 : 0) - (this.down('arrowleft') ? 1 : 0) + mouseBank, -1, 1),
      rudder: (this.down('d') ? 1 : 0) - (this.down('a') ? 1 : 0),
      brake: this.down(' '),
    };
  }
}

const clampNum = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export const CONTROL_HELP = [
  ['W / S or wheel', 'throttle'],
  ['↑ / ↓', 'stick — nose down / up'],
  ['← / →', 'bank to turn'],
  ['A / D', 'rudder · steer on ground'],
  ['hold mouse', 'steer by moving'],
  ['Space', 'air brake / wheel brake'],
  ['F', 'flaps'],
  ['G', 'landing gear'],
  ['B', 'drop the rescue crate'],
  ['C', 'chase / cockpit camera'],
  ['P', 'pause'],
  ['M', 'mute'],
  ['R', 'restart mission'],
];
