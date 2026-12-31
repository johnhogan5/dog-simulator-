// The small red marker that shows where her ball is. It keeps clear of every button, whatever the screen size.
import * as THREE from '../vendor/three/three.module.js';
import { ease, wrap } from './util.js';

const SIZE = 24, EDGE = 34, FAR = 6;      // SIZE: from the middle of the marker to the tip of its arrow

export class Finder {
  constructor(box, buttons) { this.box = box; this.arrow = box.querySelector('i'); this.buttons = buttons; this.taken = null; this.x = this.y = this.turn = 0; this.shown = false; this.v = new THREE.Vector3(); }

  // Look again at where the buttons are, the next time it matters.
  measure() { this.taken = null; }
  clear(x, y) {
    this.taken ??= this.buttons().filter(b => b.offsetWidth).map(b => ({ x: b.offsetLeft + (b.offsetParent.id === 'trickmenu' ? b.offsetParent.offsetLeft : 0), y: b.offsetTop + (b.offsetParent.id === 'trickmenu' ? b.offsetParent.offsetTop : 0), w: b.offsetWidth, h: b.offsetHeight }));
    for (const b of this.taken) {
      // every button is a circle or a pill, so measure from its middle line
      const r = Math.min(b.w, b.h) / 2, dx = Math.max(b.x + r - x, 0, x - b.x - b.w + r), dy = Math.max(b.y + r - y, 0, y - b.y - b.h + r);
      if (Math.hypot(dx, dy) < r + SIZE + 6) return false;
    }
    return true;
  }

  update(ball, distance, camera, dt) {
    const v = this.v.copy(ball).project(camera), W = innerWidth, H = innerHeight, cx = W / 2, cy = H / 2, behind = v.z > 1;
    const bx = (behind ? -v.x : v.x) * cx, by = (behind ? v.y : -v.y) * cy, mx = cx - EDGE, my = cy - EDGE, off = behind || Math.abs(bx) > mx || Math.abs(by) > my, show = off || distance > FAR;
    this.box.classList.toggle('show', show); if (!show) { this.shown = false; return; }

    // where it would like to be: over the ball, or at the edge of the screen on the way to it
    let x = bx, y = by - 30;
    if (off) { const k = Math.max(Math.abs(bx) / mx, Math.abs(by) / my, .001); x = bx / k; y = by / k; }
    x = Math.max(-mx, Math.min(mx, x)); y = Math.max(-my, Math.min(my, y));
    // from the middle of the screen toward that place, stopping short of the first button
    const long = Math.hypot(x, y); let go = 0;
    for (let r = 0; r <= long; r += 3) { if (!this.clear(cx + x * r / (long || 1), cy + y * r / (long || 1))) break; go = r; }
    if (go < long - 3) { x *= go / long; y *= go / long; }
    const turn = Math.atan2(by - y, bx - x) || 0, e = this.shown ? ease(16, dt) : 1;

    let nx = this.x + (x - this.x) * e, ny = this.y + (y - this.y) * e;
    if (!this.clear(cx + nx, cy + ny)) { nx = x; ny = y; }       // never glide across a button
    this.x = nx; this.y = ny; this.turn += wrap(turn - this.turn) * e; this.shown = true;
    this.arrow.style.setProperty('--turn', this.turn + 'rad');
    this.box.style.transform = `translate(${(nx + cx).toFixed(1)}px, ${(ny + cy).toFixed(1)}px)`;
  }
}
