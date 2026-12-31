// Brings the dog to life. Every pose is worked out from what the dog is doing right now:
// legs are placed paw-first so they do not skate, and ears, tail and body ride on springs.
import * as THREE from '../vendor/three/three.module.js';
import { JOINTS, PAW } from './dogmodel.js';
import { clamp, ease, lerp, smooth, wrap, Spring, TAU } from './util.js';

const LEGS = ['fL', 'fR', 'hL', 'hR'];
//                 front left/right, hind left/right: when each paw lands within a stride
const WALK = [.25, .75, 0, .5], TROT = [0, .5, .5, 0], GALLOP = [0, .13, .5, .63];
const v = new THREE.Vector3(), m = new THREE.Matrix4();
const near = (a, b, t) => { let d = (b - a) % 1; if (d > .5) d -= 1; if (d < -.5) d += 1; return a + d * t; };
const frac = x => x - Math.floor(x);

export class DogAnimator {
  constructor(model, terrain) {
    this.o = model; this.b = model.bones; this.terrain = terrain;
    this.phase = 0; this.time = 0; this.wagPhase = 0;
    this.lean = new Spring(90, 14); this.bend = new Spring(80, 13); this.tilt = new Spring(120, 18);
    this.squash = new Spring(260, 17); this.pitch = new Spring(110, 16);
    this.earUp = new Spring(210, 11); this.earBack = new Spring(120, 13); this.tip = new Spring(150, 8);
    this.tailSide = new Spring(60, 6); this.tailUp = new Spring(70, 8);
    this.headYaw = 0; this.headPitch = 0; this.sit = 0; this.air = 0; this.vy = 0; this.speed = 0; this.brake = 0; this.gather = 0;
    this.barkT = 9; this.happy = 0; this.jaw = 0; this.dip = 0; this.lastY = 0; this.lastVy = 0;
    this.legs = LEGS.map((name, i) => {
      const [a, e, w] = [0, 1, 2].map(n => JOINTS[name + n]), front = name[0] === 'f', p = PAW[name[0]];
      return { name, front, i, down: false, lift: 0, x: a[1], z: p[1],
        a1: Math.atan2(e[3] - a[3], e[2] - a[2]), l1: Math.hypot(e[3] - a[3], e[2] - a[2]),
        a2: Math.atan2(w[3] - e[3], w[2] - e[2]), l2: Math.hypot(w[3] - e[3], w[2] - e[2]),
        wy: w[2], wz: w[3] - p[1], bones: [0, 1, 2].map(n => this.b[name + n]), parent: this.b[front ? 'chest' : 'hips'] };
    });
    this.steps = [];   // paw landings this frame: { x, y, z, front }
  }

  jump() { this.squash.v += 2.4; }
  land(impact) { this.squash.v -= Math.min(impact, 8) * .42; }
  bark() { this.barkT = 0; this.squash.v += .5; this.happy = Math.max(this.happy, .7); }

  // look: optional world point of interest. holding: ball in mouth.
  update(dog, x, y, z, heading, dt, { look = null, holding = false } = {}) {
    if (dt <= 0) return;
    const b = this.b, root = this.o.root;
    this.time += dt; this.steps.length = 0;
    const speed = this.speed += (dog.speed - this.speed) * ease(20, dt);
    const accel = (dog.speed - (this.was ?? 0)) / dt; this.was = dog.speed;

    // --- which gait, how far through the stride
    const turning = dog.grounded ? Math.abs(dog.yawRate) * .22 : 0, pace = Math.max(speed, turning);
    const gallop = smooth(3.0, 4.6, speed), walk = 1 - smooth(.8, 1.5, pace), going = smooth(.04, .45, pace);
    const freq = lerp(lerp(1.0 + pace * .75, 2.05 + pace * .3, 1 - walk), 2.15 + speed * .14, gallop);
    this.phase = frac(this.phase + freq * dt * (going > .01 ? 1 : 0));
    const ph = this.phase, duty = lerp(lerp(.46, .62, walk), .27, gallop);
    const reach = Math.min(pace * duty / freq / 2, lerp(.17, .27, gallop)) * going;
    const lift = lerp(lerp(.085, .055, walk), .13, gallop) * going;

    // --- slow-changing moods
    const air = this.air += ((dog.grounded ? 0 : 1) - this.air) * ease(dog.grounded ? 22 : 16, dt);
    this.vy += (dog.vy - this.vy) * ease(18, dt);
    this.sit += ((dog.still > 5 && this.barkT > 1 ? 1 : 0) - this.sit) * ease(dog.still > 5 ? 4.5 : 11, dt);
    this.brake += (dog.skid - this.brake) * ease(14, dt);
    this.happy = Math.max(0, this.happy - dt * .25);
    this.barkT += dt;
    const sit = this.sit, idle = (1 - going) * (1 - sit) * (1 - air), fall = clamp(-this.vy / 4, -1, 1);

    // --- body
    const grip = clamp(speed / 7, 0, 1), rise = Math.sin(TAU * (ph + .02));
    const lean = this.lean.step(clamp(-dog.yawRate * (.03 + speed * .024), -.42, .42), dt);
    const bend = this.bend.step(clamp(dog.yawRate * .095, -.38, .38) * lerp(1, .8, gallop), dt);
    const s = Math.sin(heading), c = Math.cos(heading), ahead = this.terrain.groundSmooth(x + s * .22, z + c * .22), behind = this.terrain.groundSmooth(x - s * .28, z - c * .28);
    const slope = dog.grounded && Math.abs(ahead - y) < .5 && Math.abs(behind - y) < .5 ? Math.atan2(ahead - behind, .5) : 0;
    const tilt = this.tilt.step(clamp(slope, -.5, .5), dt);
    const push = this.pitch.step(clamp(accel * .009, -.14, .12) * (1 - air), dt);
    const squash = clamp(this.squash.step(0, dt), -.17, .07);
    const breath = Math.sin(this.time * TAU * lerp(.35, 1.6, dog.puffed)) * (.0035 + dog.puffed * .004);

    const gup = Math.cos(TAU * (ph - .43)), tuck = Math.cos(TAU * (ph - .40)) * gallop;   // gathered (+) and stretched (-)
    const bob = Math.cos(2 * TAU * (ph - .2)) * -.013 * (1 - gallop) * going * (1 - walk * .5) + gup * .042 * gallop;
    const rock = -Math.cos(TAU * (ph - .15)) * .105 * gallop;                            // + is nose up
    const noseUp = tilt * .85 + push + rock * (1 - air) + sit * .72 + air * clamp(this.vy * .085, -.4, .42) - this.brake * .10;

    b.body.position.copy(b.body.userData.rest);
    b.body.position.y += (bob - .022 * gallop - .012 * going) * (1 - air) + squash * (1 - sit) + breath * .5 - sit * .165 - this.brake * .035 + air * .01;
    b.body.position.x = -Math.sin(lean) * .16;
    b.body.position.z = b.body.userData.rest.z - this.brake * .05 - sit * .02;
    b.body.rotation.set(-noseUp, 0, lean + Math.sin(TAU * ph) * .025 * going * (1 - gallop));
    const curl = tuck * .20 * (1 - air) - air * .10 * (1 - Math.max(0, fall));
    b.hips.rotation.set(-curl - this.brake * .15, -bend * .75, 0);
    b.chest.rotation.set(curl * .55, bend * .55, 0);
    const puff = 1 + breath * 2.2; b.chest.scale.set(puff, 1, 1);

    // --- head: steadies itself, looks into turns, watches the ball
    let ty = bend * .9 + idle * Math.sin(this.time * .43) * Math.sin(this.time * .19 + 1) * .7, tp = idle * Math.sin(this.time * .31) * .1;
    if (look) {
      const dx = look.x - x, dz = look.z - z, d = Math.hypot(dx, dz), yaw = wrap(Math.atan2(dx, dz) - heading);
      if (d < 9 && d > .35 && Math.abs(yaw) < 1.9) {
        const k = 1 - .4 * gallop; ty = lerp(ty, clamp(yaw, -1.1, 1.1), k);
        tp = lerp(tp, clamp(-Math.atan2(look.y - y - .75, d), -.6, .75), k);
      }
    }
    this.headYaw += (ty - this.headYaw) * ease(7, dt); this.headPitch += (tp - this.headPitch) * ease(7, dt);
    this.dip *= 1 - ease(7, dt);
    const woof = this.barkT < .32 ? Math.sin(Math.min(1, this.barkT / .3) * Math.PI) : 0;
    const steady = noseUp * .8 - curl * .5;
    b.neck.rotation.set(steady * .55 + lerp(.0, .42, grip) + this.headPitch * .35 - woof * .22 + this.dip * .9 + (1 - going) * -.08 + squash * -1.2 + sit * .12 - air * .1,
      this.headYaw * .45, -lean * .35);
    b.head.rotation.set(steady * .45 - lerp(0, .40, grip) + this.headPitch * .65 - woof * .3 + this.dip * .25 + squash * -.8 + sit * .1,
      this.headYaw * .55, -lean * .35 + idle * Math.sin(this.time * .27 + 2) * .06);

    // --- mouth: bark, pant, carry
    const pant = dog.puffed > .12 && !holding ? .14 + dog.puffed * .12 + Math.sin(this.time * TAU * 3.1) * .055 : 0;
    this.jaw += ((holding ? .56 : Math.max(woof * .62, pant, .03)) - this.jaw) * ease(30, dt);
    b.jaw.rotation.x = this.jaw;

    // --- ears ride on springs
    const vyNow = (y + b.body.position.y - this.lastY) / dt; this.lastY = y + b.body.position.y;
    const jolt = clamp((vyNow - this.lastVy) / dt, -60, 60); this.lastVy = vyNow;
    const flap = this.earUp.step(clamp(-jolt * .010 - vyNow * .16, -.25, 1.15) + .06 + grip * .30 + woof * .2, dt);
    const back = this.earBack.step(grip * .75 + clamp(accel * .02, -.3, .3), dt), tip = this.tip.step(flap * .8, dt);
    for (const [k, sgn] of [['L', 1], ['R', -1]]) {
      const swing = clamp(lean * .8 + this.lean.v * .05, -.3, .5) * sgn;
      b['ear' + k].rotation.set(back, 0, sgn * clamp(flap + swing, -.12, 1.5));
      b['tip' + k].rotation.set(back * .5, 0, sgn * clamp(tip + swing, -.15, 1.1));
    }

    // --- tail
    const joy = Math.max(this.happy, holding ? .8 : 0), wagSpeed = lerp(2.1, 3.9, joy) + going * .5;
    this.wagPhase += wagSpeed * dt * TAU;
    const amp = lerp(lerp(.24 + idle * .05, .36, joy), .085, gallop) * (1 - air * .6);
    const side = this.tailSide.step(-bend * .5 - dog.yawRate * .05, dt);
    const up = this.tailUp.step(lerp(.16, .2, going) + joy * .1 + gallop * .02 + air * clamp(-this.vy * .06, -.25, .3) - sit * .02, dt);
    for (let i = 0; i < 5; i++) {
      const t = b['tail' + i];
      t.rotation.y = Math.sin(this.wagPhase - i * .75) * amp * (.6 + i * .16) + side * .35;
      t.rotation.x = up * (i ? .8 : 1.6) + Math.sin(TAU * ph - i * .9) * .09 * gallop + (i ? 0 : sit * .45);
    }
    b.hips.rotation.y += Math.sin(this.wagPhase + .6) * amp * .16 * (1 - gallop);     // the whole back end joins in

    root.position.set(x, y, z); root.rotation.set(0, heading, 0);
    root.updateMatrixWorld(true);
    m.copy(root.matrixWorld).invert();

    // --- legs
    const off = i => near(near(TROT[i], WALK[i], walk), GALLOP[i], gallop);
    for (const L of this.legs) {
      const p = frac(ph + 1 - off(L.i)), stance = p < duty;
      let fz, fy, roll;
      if (stance) { const t = p / duty; fz = reach * (1 - 2 * t); fy = 0; roll = lerp(-.12, .42, t * t) * going; }
      else {
        const t = (p - duty) / (1 - duty), e = t * t * (3 - 2 * t);
        fz = lerp(-reach, reach, e); fy = Math.sin(Math.PI * Math.pow(t, .8)) * lift;
        roll = (Math.sin(Math.PI * Math.min(1, t * 1.15)) * (L.front ? 1.15 : .8) + lerp(.42, -.12, t) * .5) * going;
      }
      fz += L.z + (L.front ? .02 * gallop : .06 * gallop) + this.brake * (L.front ? .13 : .16);
      fz *= 1; if (this.brake > .3) { fy *= 1 - this.brake; roll *= 1 - this.brake; }

      if (stance && !L.down && going > .35 && dog.grounded && this.air < .4) {
        const lx = L.x, wx = x + c * lx + s * fz, wz = z - s * lx + c * fz;
        this.steps.push({ x: wx, y, z: wz, front: L.front, gallop });
      }
      L.down = stance;

      // plant each paw on the real ground under it
      let lx = L.x * (1 - .25 * gallop), gy = 0;
      if (dog.grounded) { const g = this.terrain.groundSmooth(x + c * lx + s * fz, z - s * lx + c * fz) - y; gy = Math.abs(g) < .3 ? g : 0; }
      L.lift += (gy - L.lift) * ease(24, dt); fy += L.lift * (1 - air);

      if (sit > .001) {
        fz = lerp(fz, L.front ? .125 : .0, sit); fy = lerp(fy, L.front ? 0 : .012, sit); roll = lerp(roll, L.front ? 0 : -.8, sit);
        if (!L.front) lx *= 1 + .75 * sit;
      }
      if (air > .001) {
        const u = smooth(-.5, .7, fall);   // 0 going up, 1 coming down
        const jz = L.front ? lerp(.33, .31, u) : lerp(-.47, -.20, u), jy = L.front ? lerp(.17, .05, u) : lerp(.03, .11, u), jr = L.front ? lerp(1.3, .15, u) : lerp(1.25, .5, u);
        const odd = (L.i % 2 ? 1 : -1) * .03;
        fz = lerp(fz, jz + odd, air); fy = lerp(fy, jy + odd * .5, air); roll = lerp(roll, jr, air);
      }

      // wrist or hock from the paw, then bend the two bones above to meet it
      const cr = Math.cos(roll), sr = Math.sin(roll), wy = fy + L.wy * cr - L.wz * sr, wz = fz + L.wy * sr + L.wz * cr;
      v.set(lx, wy, wz).applyMatrix4(root.matrixWorld);
      L.parent.worldToLocal(v).sub(L.bones[0].position);
      const spread = Math.atan2(v.x, -v.y), down = -Math.hypot(v.x, v.y);
      const d = clamp(Math.hypot(down, v.z), Math.abs(L.l1 - L.l2) + .01, L.l1 + L.l2 - .001), aim = Math.atan2(v.z, down);
      const k = Math.acos(clamp((L.l1 * L.l1 + d * d - L.l2 * L.l2) / (2 * L.l1 * d), -1, 1)) * (L.front ? 1 : -1);
      const a1 = aim + k, ex = L.l1 * Math.cos(a1), ez = L.l1 * Math.sin(a1), a2 = Math.atan2(d * Math.sin(aim) - ez, d * Math.cos(aim) - ex);
      const r1 = wrap(a1 - L.a1), r2 = wrap(a2 - L.a2);
      L.bones[0].rotation.set(r1, 0, spread, 'ZXY');
      L.bones[1].rotation.x = r2 - r1;
      const above = -noseUp + (L.front ? curl * .55 : -curl - this.brake * .15);
      L.bones[2].rotation.x = wrap(roll - r2 - above);
    }
  }
}
