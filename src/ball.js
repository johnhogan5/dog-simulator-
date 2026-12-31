// Ro's own ball. Too big to carry, so she noses it along, or has it kicked back out in front of her.
import * as THREE from '../vendor/three/three.module.js';
import { BALL_RADIUS } from './physics.js';
import { surfaceAt } from './surfaces.js';
import { clamp, rand, wrap } from './util.js';

const NOSE = .5, REACH = .35, WINDUP = .2, REST = .75, PUSH_REACH = 1.1;
export const BUMP_SPEED = 4;        // faster than this she bumps it along without breaking stride

export class RedBall {
  constructor(scene, model, physics, terrain, x, z) {
    this.physics = physics; this.terrain = terrain; this.events = []; this.quiet = 0; this.windup = 0; this.rest = 0; this.lost = 0; this.hop = 0;
    const y = terrain.ground(x, z) + BALL_RADIUS;
    this.body = physics.makeBall(x, y + .02, z);
    this.mesh = model; model.traverse(o => { o.frustumCulled = false; }); scene.add(model);
    this.pos = new THREE.Vector3(x, y, z); this.prev = this.pos.clone(); this.lastV = new THREE.Vector3();
  }

  distance(dog) { return Math.hypot(this.pos.x - dog.pos.x, this.pos.z - dog.pos.z); }
  noseGap(dog) {
    const h = dog.heading; return Math.hypot(this.pos.x - dog.pos.x - Math.sin(h) * NOSE, this.pos.z - dog.pos.z - Math.cos(h) * NOSE);
  }
  // how far off to the side it is, seen by the dog
  side(dog) { return wrap(Math.atan2(this.pos.x - dog.pos.x, this.pos.z - dog.pos.z) - dog.heading); }
  level(dog) { const d = this.pos.y - dog.pos.y; return d < .6 && d > -.35; }
  close(dog) { return this.noseGap(dog) < PUSH_REACH && Math.abs(this.side(dog)) < 1.2 && this.level(dog); }
  // what the ball button would do now
  action(dog) { return this.close(dog) ? 'Push' : 'Ball'; }

  press(dog, yaw) {
    const a = this.action(dog);
    if (a === 'Push') { if (!this.windup) this.lean(dog); } else this.kickOut(dog, yaw);
    return a;
  }

  // Start a push. The ball leaves WINDUP seconds later, when her nose gets there.
  lean(dog) { this.windup = WINDUP; this.rest = REST; this.events.push({ type: 'nudge', bump: dog.speed > BUMP_SPEED }); }

  knock(dog) {
    if (this.noseGap(dog) > PUSH_REACH || !this.level(dog)) return;        // she was steered away
    const a = dog.heading + clamp(this.side(dog), -.6, .6) * .6 + rand(-.06, .06), s = Math.sin(a), c = Math.cos(a), v = 3.4 + dog.speed * 1.05;
    this.body.wakeUp(); this.body.setLinvel({ x: s * v, y: 1.1 + dog.speed * .16, z: c * v }, true);
    this.body.setAngvel({ x: c * v / BALL_RADIUS * .7, y: rand(-4, 4), z: -s * v / BALL_RADIUS * .7 }, true);
    this.lastV.set(s * v, 1.1, c * v); this.quiet = .1; this.events.push({ type: 'knock', speed: v });
  }

  // Kicked out from behind her, over her back, to open ground in front.
  kickOut(dog, yaw) {
    const T = this.terrain, eye = { x: dog.pos.x, y: dog.pos.y + 1, z: dog.pos.z }; let spot = null;
    search: for (const far of [9, 7.5, 6, 4.5, 3]) for (const turn of [0, .3, -.3, .65, -.65, 1.1, -1.1, 1.7, -1.7, 2.4, -2.4, 3.1]) {
      const a = yaw + turn, x = dog.pos.x + Math.sin(a) * far, z = dog.pos.z + Math.cos(a) * far;
      let open = true; for (let i = 0; i < 8 && open; i++) open = !T.isSolid(x + Math.cos(i * .785) * .5, z + Math.sin(i * .785) * .5);
      const y = T.ground(x, z); if (!open || T.inBush(x, z) || Math.abs(y - dog.pos.y) > 3) continue;
      if (!this.physics.clearLine(eye, { x, y: Math.max(y, dog.pos.y) + 1, z })) continue;
      spot = { x, y, z, a, far }; break search;
    }
    if (!spot) spot = { x: dog.pos.x + Math.sin(yaw), y: dog.pos.y, z: dog.pos.z + Math.cos(yaw), a: yaw, far: 1 };
    const back = Math.min(1.1, this.physics.castCamera(eye, { x: -Math.sin(spot.a), y: 0, z: -Math.cos(spot.a) }, 1.4));
    const p = new THREE.Vector3(dog.pos.x - Math.sin(spot.a) * back, dog.pos.y + 1.25, dog.pos.z - Math.cos(spot.a) * back), time = .5 + spot.far * .05;
    this.place(p); this.body.setLinvel({ x: (spot.x - p.x) / time, y: (spot.y - p.y) / time + 4.905 * time, z: (spot.z - p.z) / time }, true);
    this.body.setAngvel({ x: Math.cos(spot.a) * 12, y: rand(-6, 6), z: -Math.sin(spot.a) * 12 }, true);
    this.quiet = .1; this.windup = 0; this.rest = .7; this.events.push({ type: 'kick' });
  }

  // Could she stand somewhere with her nose at this point?
  canReach(x, y, z) {
    const T = this.terrain;
    for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, px = x - Math.sin(a) * NOSE, pz = z - Math.cos(a) * NOSE, g = T.ground(px, pz); if (!T.isSolid(px, pz) && T.map.canStand(px, pz, g) && y - g < .6 && y - g > -.35) return true; }
    return false;
  }
  // It rolled under a hedge or behind a pot: hop out to the nearest open ground.
  hopOut() {
    const T = this.terrain, { x, y, z } = this.pos;
    for (let r = .5; r < 6; r += .3) for (let i = 0; i < 16; i++) {
      const a = i * Math.PI / 8, tx = x + Math.sin(a) * r, tz = z + Math.cos(a) * r, g = T.ground(tx, tz);
      if (T.isSolid(tx, tz) || !T.map.canStand(tx, tz, g, .4) || T.inBush(tx, tz) || Math.abs(g - y) > 1.5 || !this.canReach(tx, g + BALL_RADIUS, tz)) continue;
      const time = .55 + r * .05, ty = g + BALL_RADIUS + .05;
      this.hop = time; this.physics.ballTouches(false); this.body.wakeUp(); this.body.setLinearDamping(0);
      this.body.setLinvel({ x: (tx - x) / time, y: (ty - y) / time + 4.905 * time, z: (tz - z) / time }, true); this.quiet = time + .02; this.events.push({ type: 'hop' }); return;
    }
  }

  place(p) {
    this.hop = this.lost = 0; this.physics.ballTouches(true);
    this.body.setEnabled(true); this.body.setTranslation(p, true); this.pos.copy(p); this.prev.copy(p); this.lastV.set(0, 0, 0);
  }

  // After each physics step.
  update(dog, dt) {
    this.quiet -= dt; this.rest -= dt; this.prev.copy(this.pos);
    const p = this.body.translation(), v = this.body.linvel(), T = this.terrain; this.pos.set(p.x, p.y, p.z);
    if (this.hop > 0) { if ((this.hop -= dt) <= 0) { this.physics.ballTouches(true); this.body.setLinvel({ x: v.x * .15, y: 0, z: v.z * .15 }, true); } this.lastV.set(v.x, v.y, v.z); return; }
    const hit = Math.hypot(v.x - this.lastV.x, v.y - this.lastV.y + 9.81 * dt, v.z - this.lastV.z);
    if (hit > .7 && this.quiet <= 0) { this.events.push({ type: 'bounce', hit }); this.quiet = .05; }
    this.lastV.set(v.x, v.y, v.z);

    // grass and bushes slow it, and it can never fall through the world
    const g = T.ground(p.x, p.z), rolling = p.y < g + BALL_RADIUS + .03;
    this.body.setLinearDamping(T.inBush(p.x, p.z) && p.y < g + 1 ? 4 : rolling ? (surfaceAt(p.x, p.z) === 'grass' ? 1.25 : .55) : .12);
    if (p.y < g - .35 || !Number.isFinite(p.y)) { this.body.setTranslation({ x: p.x, y: g + .1, z: p.z }, true); this.body.setLinvel({ x: 0, y: 0, z: 0 }, true); }
    this.lost = Math.hypot(v.x, v.z) < .4 && !this.canReach(p.x, p.y, p.z) ? this.lost + dt : 0;
    if (this.lost > .7) { this.lost = 0; this.hopOut(); return; }
    this.creep = rolling && Math.hypot(v.x, v.y, v.z) < .3 ? (this.creep || 0) + dt : 0;
    if (this.creep > .5) { this.body.setLinvel({ x: 0, y: 0, z: 0 }, false); this.body.setAngvel({ x: 0, y: 0, z: 0 }, false); this.body.sleep(); this.creep = 0; }

    // Her nose is nearly there: push. Judged by closing speed, so a sprinting dog starts sooner.
    if (this.windup > 0) { if ((this.windup -= dt) <= 0) { this.windup = 0; this.knock(dog); } return; }
    const s = Math.sin(dog.heading), c = Math.cos(dog.heading), closing = dog.speed - v.x * s - v.z * c;
    if (this.rest <= 0 && dog.grounded && dog.speed > .5 && closing > .3 && Math.abs(this.side(dog)) < .75 && this.level(dog)
      && this.noseGap(dog) < Math.max(REACH, BALL_RADIUS + closing * WINDUP)) this.lean(dog);
  }

  draw(alpha) { this.mesh.position.lerpVectors(this.prev, this.pos, alpha); const r = this.body.rotation(); this.mesh.quaternion.set(r.x, r.y, r.z, r.w); }
}
