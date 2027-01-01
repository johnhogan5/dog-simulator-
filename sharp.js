// Keeps the picture as sharp as the phone can carry, and gives sharpness back as soon as there is room for it.
//
//   import { Sharp } from './sharp.js';
//   const sharp = new Sharp({ resize, ro, cover, sun });
//       resize(ratio): sets the pixel ratio and the canvas size     ro, cover, sun: her, the RealGround, the RealLight
//   sharp.tick(seconds);      // every frame, from the title screen on, with the real time since the last frame (not capped)
//   sharp.show();             // a small line with the speed and the sharpness. Call again to hide it
//
// What went wrong before: any second under 50 frames (loading, a shadow picture, low power mode) took sharpness away for good.
// Now, when the phone is slow for a while, it first looks for one second whether a lighter picture is any faster. If not (low power mode
// holds every page at 30), the picture stays sharp. If it is, it goes down one step at a time, and climbs again after a few smooth seconds.

//             pixels per point, fur layers, grass, full light
const STEPS = [[2.5, 10, 1, 1], [2, 10, 1, 1], [2, 7, .75, 1], [1.75, 6, .5, 1], [1.5, 5, .5, 0], [1.25, 4, .4, 0]];
const START = 1, LAST = 4, WINDOW = 45, SETTLE = 14;            // steps below LAST are only for phones that cannot hold 28

const mid = (a, k = .5) => a.slice().sort((x, y) => x - y)[Math.floor(a.length * k)];

export class Sharp {
  constructor({ resize, ro, cover, sun, screen = window.devicePixelRatio || 1, fixed = false }) {
    Object.assign(this, { resize, ro, cover, sun, screen, fixed }); this.times = []; this.skip = 120; this.good = 0; this.bad = 0; this.clock = 0; this.goal = 1 / 52; this.test = null; this.rose = -1; this.burned = STEPS.map(() => [0, 20]); this.fps = 0;
    if (!fixed) this.go(START);
  }
  get ratio() { return Math.max(1, Math.min(this.screen, STEPS[this.step][0])); }
  go(k) {
    const old = this.step; this.step = k; const [, fur, grass, fine] = STEPS[k], r = this.ratio; this.times.length = 0; this.skip = SETTLE; this.good = this.bad = 0;
    if (old === undefined || r !== this.was) this.resize(this.was = r); this.ro?.setFur(fur); this.cover?.setAmount(grass); this.sun?.setQuality(fine);
  }
  tick(dt) {
    if (this.fixed || !(dt > 0)) return; this.clock += dt; if (dt > .25) { this.skip = Math.max(this.skip, 10); return; }        // the page was away
    if (this.skip > 0) { this.skip--; return; } this.times.push(dt); if (this.times.length < WINDOW) return;
    const t = mid(this.times); this.times.length = 0; this.fps = 1 / t; this.label();
    if (this.test) { const w = this.test; this.test = null;
      if (t > w.t * .92) { this.goal = t * 1.12; this.go(w.from); }        // the lightest picture is no faster: the phone holds the page at this speed, so keep it sharp
      else { this.helps = this.clock; this.go(Math.min(w.from + 1, LAST)); }
      return; }
    if (t < this.goal * .6) this.goal = 1 / 52;
    if (t > this.goal) { this.good = 0; if (++this.bad < (this.clock - (this.helps ?? -99) < 30 ? 2 : 3)) return;
      const b = this.burned[this.step]; b[0] = this.clock + b[1]; b[1] = Math.min(b[1] * 2, 300);
      if (this.rose === this.step) { this.rose = -1; this.go(this.step + 1); return; }
      if (this.clock - (this.helps ?? -99) > 90) { const from = this.step; this.go(STEPS.length - 1); this.test = { t, from }; return; }
      if (this.step < (t > 1 / 28 ? STEPS.length - 1 : LAST)) this.go(this.step + 1);
      return; }
    this.bad = 0; if (++this.good >= 5 && this.step > 0 && this.clock > this.burned[this.step - 1][0]) { this.rose = this.step - 1; this.go(this.step - 1); }
  }
  show() {
    if (this.line) { this.line.remove(); this.line = null; return; }
    this.line = Object.assign(document.createElement('div'), { id: 'speed' }); this.line.style.cssText = 'position:fixed;left:50%;top:6px;transform:translateX(-50%);z-index:50;padding:2px 9px;border-radius:9px;background:#0008;color:#fff;font:600 11px/1.5 system-ui;pointer-events:none'; document.body.append(this.line); this.label();
  }
  label() { if (this.line) this.line.textContent = `${Math.round(this.fps)} frames a second, sharpness ${this.ratio.toFixed(2)} of ${this.screen.toFixed(1)}`; }
}
