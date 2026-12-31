export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// frame-rate independent "move toward": fraction of the gap to close this step
export const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const rand = (a, b) => a + Math.random() * (b - a);
export const TAU = Math.PI * 2;

// Springy follower. Low damping gives floppy ears, high damping gives a firm landing.
export class Spring {
  constructor(stiffness, damping, x = 0) { this.k = stiffness; this.d = damping; this.x = x; this.v = 0; }
  step(target, dt) {
    const n = dt > 0.009 ? 2 : 1, h = dt / n;
    for (let i = 0; i < n; i++) { this.v += ((target - this.x) * this.k - this.v * this.d) * h; this.x += this.v * h; }
    return this.x;
  }
}
