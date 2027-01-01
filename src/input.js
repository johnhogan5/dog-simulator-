// Thumbs and keys. Left side is a stick that appears under the thumb, right side looks around, plus the buttons.
import { clamp } from './util.js';

const LOOK = .0062;     // radians per point dragged
export const TRICKS = ['sit', 'lie', 'paw', 'spin'];
const BUTTONS = ['sprint', 'jump', 'bark', 'ball', 'tricks', 'dig', ...TRICKS];

export class Input {
  constructor(el) {
    this.x = 0; this.y = 0; this.mute = this.sky = false; for (const k of BUTTONS) this[k] = false;
    this.lookX = 0; this.lookY = 0; this.looking = false; this.keys = new Set(); this.held = new Map(); this.stick = [0, 0];
    this.el = el; this.base = el.stick; this.knob = el.knob;
    const on = (t, e, f) => t.addEventListener(e, f, { passive: false });

    on(el.left, 'pointerdown', e => {
      e.preventDefault(); if ([...this.held.values()].some(h => h.kind === 'stick')) return;
      this.grab(el.left, e, 'stick');
      // Press inside the ring and it steers at once. Press anywhere else on the left and the ring comes to the thumb.
      const h = this.held.get(e.pointerId), box = this.base.getBoundingClientRect(), r = this.base.offsetWidth / 2;
      h.cx = box.left + r; h.cy = box.top + r;
      if (Math.hypot(e.clientX - h.cx, e.clientY - h.cy) > r) {
        h.cx = clamp(e.clientX, r + 6, innerWidth * .45); h.cy = clamp(e.clientY, r + 6, innerHeight - r - 6);
      }
      this.showStick(h, e);
    });
    on(el.right, 'pointerdown', e => { e.preventDefault(); this.grab(el.right, e, 'look'); });
    for (const k of BUTTONS) on(el[k], 'pointerdown', e => {
      e.preventDefault(); e.stopPropagation(); this.grab(el[k], e, k); el[k].classList.add('on');
      this[k] = true;
    });
    on(el.mute, 'click', () => { this.mute = true; });
    on(el.sky, 'click', () => { this.sky = true; });

    on(window, 'pointermove', e => {
      const h = this.held.get(e.pointerId); if (!h) return;
      e.preventDefault();
      if (h.kind === 'stick') this.showStick(h, e);
      else if (h.kind === 'look' || h.kind === 'sprint') {     // sprint thumb can steer the view too
        this.lookX += (e.clientX - h.x) * LOOK; this.lookY += (e.clientY - h.y) * LOOK;
        h.moved = (h.moved || 0) + Math.abs(e.clientX - h.x) + Math.abs(e.clientY - h.y);
      }
      h.x = e.clientX; h.y = e.clientY;
      this.looking = [...this.held.values()].some(q => (q.kind === 'look' || q.kind === 'sprint') && q.moved > 8);
    });
    for (const n of ['pointerup', 'pointercancel']) on(window, n, e => this.release(e.pointerId));

    on(window, 'keydown', e => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^(Arrow|Space)/.test(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'Space') this.jump = true;
      if (e.code === 'KeyB') this.bark = true;
      if (e.code === 'KeyE') this.ball = true;
      if (e.code === 'KeyT') this.tricks = true;
      if (/^Digit[1-4]$/.test(e.code)) this[TRICKS[e.code[5] - 1]] = true;
      if (e.code === 'KeyM') this.mute = true;
      if (e.code === 'KeyN') this.sky = true;
    });
    on(window, 'keyup', e => this.keys.delete(e.code));
    on(window, 'blur', () => this.clear());
    document.addEventListener('visibilitychange', () => document.hidden && this.clear());
    // Safari: no pinch, no double-tap zoom, no text loupe
    for (const n of ['gesturestart', 'dblclick', 'contextmenu', 'selectstart']) on(document, n, e => e.preventDefault());
    on(document, 'touchmove', e => e.preventDefault());
  }

  grab(target, e, kind) {
    try { target.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    this.held.set(e.pointerId, { kind, x: e.clientX, y: e.clientY });
  }
  showStick(h, e) {
    const r = this.base.offsetWidth / 2, max = r * .72;
    let dx = e.clientX - h.cx, dy = e.clientY - h.cy; const d = Math.hypot(dx, dy);
    if (d > max) { // the base trails a thumb that wanders off
      const over = d - max; if (over > r * .6) { h.cx += dx / d * (over - r * .6); h.cy += dy / d * (over - r * .6); }
      dx *= max / d; dy *= max / d;
    }
    this.stick[0] = dx / max; this.stick[1] = -dy / max;
    this.base.style.left = h.cx - r + 'px'; this.base.style.top = h.cy - r + 'px'; this.base.style.bottom = 'auto';
    this.base.classList.add('on'); this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
  }
  release(id) {
    const h = this.held.get(id); if (!h) return;
    this.held.delete(id);
    if (h.kind === 'stick') {
      this.stick[0] = this.stick[1] = 0; this.base.classList.remove('on'); this.knob.style.transform = '';
      this.base.style.left = this.base.style.top = this.base.style.bottom = '';
    } else if (BUTTONS.includes(h.kind)) this.el[h.kind].classList.remove('on');
    this.looking = [...this.held.values()].some(q => (q.kind === 'look' || q.kind === 'sprint') && q.moved > 8);
  }
  clear() { for (const id of [...this.held.keys()]) this.release(id); this.keys.clear(); }

  // Call once a frame.
  read() {
    const k = (...c) => c.some(n => this.keys.has(n)) ? 1 : 0;
    const x = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), y = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown'), l = Math.hypot(x, y) || 1;
    this.x = clamp(this.stick[0] + x / l, -1, 1); this.y = clamp(this.stick[1] + y / l, -1, 1);
    this.sprint = k('ShiftLeft', 'ShiftRight') > 0 || [...this.held.values()].some(h => h.kind === 'sprint');
  }
  // is this button, or this key, down right now?
  holding(name, key) { return this.keys.has(key) || [...this.held.values()].some(h => h.kind === name); }
  take(name) { const v = this[name]; this[name] = false; return v; }
}
