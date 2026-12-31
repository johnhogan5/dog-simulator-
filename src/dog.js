// How the dog moves. No drawing in here, so it can be tested without a browser.
import { clamp, ease, lerp, smooth, wrap, TAU } from './util.js';
import { surfaceAt } from './surfaces.js';
import { DOG_RADIUS } from './physics.js';
import { STEP_UP } from './terrain.js';

export const TROT = 2.1, SPRINT = 7;
const GRAVITY = 15, JUMP = 4.9, COYOTE = 0.1, BUFFER = 0.14;

export class Dog {
  constructor(terrain, physics, x, z, heading) {
    this.terrain = terrain; this.physics = physics;
    this.pos = { x, y: 0, z }; this.prev = { x, y: 0, z, heading };
    this.pos.y = terrain.groundSmooth(x, z);
    this.heading = heading; this.yawRate = 0;
    this.speed = 0; this.vx = 0; this.vz = 0; this.vy = 0;
    this.grounded = true; this.air = 0; this.jumpAsk = 1;
    this.stepOffset = 0;           // hides sudden height changes on stairs
    this.surface = surfaceAt(x, z); this.bush = 0; this.skid = 0; this.still = 0; this.puffed = 0;
    this.safe = { ...this.pos }; this.stuck = 0;
    this.events = [];
    physics.placeDog(x, this.pos.y, z);
  }

  // Highest thing under the paws that is low enough to stand on.
  support(x, z, y) {
    const t = this.terrain;
    let best = t.groundSmooth(x, z);
    if (best > y + STEP_UP + 0.01) best = -99;
    for (let i = 0; i < 12; i++) {
      const a = i * TAU / 12, g = t.ground(x + Math.cos(a) * (DOG_RADIUS + 0.025), z + Math.sin(a) * (DOG_RADIUS + 0.025));
      // only real edges count here, gentle slopes use the smooth center height
      if (g > best + 0.12 && g <= y + STEP_UP + 0.01) best = g;
    }
    return best < -90 ? t.ground(x, z) : best;
  }

  // input: { x, y } stick (-1..1, y forward), sprint, jump (true on the press), camYaw
  update(input, dt) {
    const p = this.pos, t = this.terrain;
    this.prev.x = p.x; this.prev.y = p.y + this.stepOffset; this.prev.z = p.z; this.prev.heading = this.heading;

    const mag = Math.min(1, Math.hypot(input.x, input.y)), moving = mag > 0.12;
    const want = moving ? input.camYaw - Math.atan2(input.x, input.y) : this.heading;
    const diff = wrap(want - this.heading), run = clamp(this.speed / SPRINT, 0, 1);

    // Low bushes slow the dog and rustle.
    const inBush = this.grounded && t.inBush(p.x, p.z);
    this.bush += ((inBush ? 1 : 0) - this.bush) * ease(10, dt);

    // Speed builds and fades. Big changes of direction plant the paws and skid.
    let target = moving ? (input.sprint ? SPRINT : TROT * clamp((mag - 0.12) / 0.7, 0.25, 1)) : 0;
    target *= lerp(1, 0.38, this.bush);
    const reversing = this.grounded && Math.abs(diff) > 1.8 && this.speed > 2.6;
    if (reversing) target = 1.2;
    else target *= 1 - 0.4 * smooth(0.4, 1.8, Math.abs(diff)) * run;
    const braking = this.grounded && this.speed - target > 1.5;
    this.skid += ((braking && this.speed > 2 ? 1 : 0) - this.skid) * ease(12, dt);
    const up = 9.5 * (1 - 0.45 * run), down = reversing ? 13 : 8;
    if (this.grounded) this.speed += clamp((target - this.speed) * 6 * dt, -down * dt, up * dt);
    if (!moving && this.speed < 0.03) this.speed = 0;

    // Turning is quick when slow and wide when fast.
    const most = lerp(8.5, 3.3, smooth(0.1, 1, run)) * (this.grounded ? 1 : 0.45);
    this.yawRate += (clamp(diff * 9, -most, most) - this.yawRate) * ease(16, dt);
    this.heading = wrap(this.heading + this.yawRate * dt);

    // Paws grip well on the ground and hardly at all in the air.
    const grip = ease(this.grounded ? 14 : 1.2, dt), sx = Math.sin(this.heading), sz = Math.cos(this.heading);
    this.vx += (sx * this.speed - this.vx) * grip;
    this.vz += (sz * this.speed - this.vz) * grip;

    // Jump, forgiving about being a moment early or late.
    this.jumpAsk = input.jump ? 0 : this.jumpAsk + dt;
    if (this.jumpAsk < BUFFER && (this.grounded || this.air < COYOTE) && this.vy <= 0.01) {
      this.vy = JUMP; this.grounded = false; this.air = 1; this.jumpAsk = 1;
      this.events.push({ type: 'jump', speed: this.speed });
    }

    // Slide along solid things.
    this.physics.placeDog(p.x, p.y, p.z);
    const dx = this.vx * dt, dz = this.vz * dt, asked = Math.hypot(dx, dz);
    if (asked > 1e-6) {
      const m = this.physics.slideDog(dx, dz);
      const got = Math.hypot(m.x, m.z);
      p.x += m.x; p.z += m.z;
      if (got < asked * 0.97) {
        const slip = got / asked;
        if (slip < 0.35 && this.speed > 4 && this.grounded) this.events.push({ type: 'bonk', speed: this.speed });
        this.vx = m.x / dt; this.vz = m.z / dt;
        this.speed = Math.min(this.speed, Math.max(got / dt, this.speed * (1 - 8 * dt)));
        // turn the body along the wall instead of running into it sideways
        if (slip > 0.25) this.heading = wrap(this.heading + wrap(Math.atan2(m.x, m.z) - this.heading) * ease(7, dt));
      }
    }

    // Height.
    const under = this.support(p.x, p.z, p.y);
    if (this.grounded) {
      if (under >= p.y - STEP_UP - 0.03) this.setHeight(under);
      else { this.grounded = false; this.air = 0; this.vy = 0; }
    } else {
      this.air += dt;
      this.vy -= GRAVITY * dt;
      const y = p.y + this.vy * dt;
      if (this.vy <= 0 && y <= under) {
        const hit = -this.vy;
        this.setHeight(under);
        this.grounded = true; this.vy = 0; this.air = 0;
        this.events.push({ type: 'land', impact: hit, speed: this.speed });
      } else p.y = y;
    }
    this.stepOffset -= clamp(this.stepOffset * ease(15, dt), -5 * dt, 5 * dt);
    this.physics.dogBody.setNextKinematicTranslation({ x: p.x, y: p.y + this.physics.dogLift, z: p.z });

    // Should never be needed, but a stuck dog is no fun: go back to the last good place.
    if (this.physics.dogStuck(p.x, p.y, p.z)) {
      if ((this.stuck += dt) > 0.5) { Object.assign(p, this.safe); this.vy = 0; this.stuck = 0; this.events.push({ type: 'rescued' }); }
    } else { this.stuck = 0; if (this.grounded) { this.safe.x = p.x; this.safe.y = p.y; this.safe.z = p.z; } }

    this.surface = surfaceAt(p.x, p.z);
    this.still = moving || this.speed > 0.1 || !this.grounded ? 0 : this.still + dt;
    this.puffed = clamp(this.puffed + (this.speed > 4.5 ? dt / 5 : -dt / 9), 0, 1);
  }

  setHeight(y) {
    this.stepOffset = clamp(this.stepOffset + this.pos.y - y, -0.7, 0.7);
    this.pos.y = y;
  }
}
