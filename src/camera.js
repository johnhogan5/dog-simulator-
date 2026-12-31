// Follows the dog from behind. Swings round gently on its own, eases back at a sprint, never enters walls or ground.
import * as THREE from '../vendor/three/three.module.js';
import { clamp, ease, lerp, smooth, wrap } from './util.js';

const REST = .20;       // how far down the camera looks when left alone
const CLEAR = .38;      // how far the eye stays off the ground

const DOWN = { x: 0, y: -1, z: 0 }, UP = { x: 0, y: 1, z: 0 }, EYE = .16;      // EYE: size of the ball that stands in for the camera

export class FollowCamera {
  constructor(camera, physics, terrain) {
    this.cam = camera; this.physics = physics; this.terrain = terrain;
    this.yaw = 0; this.pitch = REST; this.idle = 9; this.room = 2.6; this.fast = 0; this.shake = 0;
    this.at = new THREE.Vector3(); this.dir = new THREE.Vector3(); this.aim = new THREE.Vector3(); this.pos = new THREE.Vector3();
    this.over = this.lift = 0; this.time = 0; this.show = null;
  }
  snap(x, y, z, yaw) { this.at.set(x, y + .66, z); this.yaw = yaw; this.pitch = REST; this.fast = this.over = this.lift = 0; this.room = 1.6; }

  look(dx, dy) {
    this.yaw = wrap(this.yaw - dx); this.pitch = clamp(this.pitch + dy, -.32, 1.1); this.idle = 0;
  }

  // Swing round to where her face and front paws can be seen, on the side with more room. Ends when she moves or the player looks around.
  showOff(heading) {
    let best = 1.4; this.show = null;
    for (const a of [2.35, -2.35, 1.7, -1.7]) {
      const yaw = heading + a, r = this.physics.castCamera({ x: this.at.x, y: this.at.y, z: this.at.z }, { x: -Math.sin(yaw) * .98, y: .2, z: -Math.cos(yaw) * .98 }, 2.6) - Math.abs(wrap(yaw - this.yaw)) * .1;
      if (r > best) { best = r; this.show = wrap(yaw); }
    }
  }

  update(dog, x, y, z, heading, looking, dt) {
    this.time += dt; this.idle = looking ? 0 : this.idle + dt;
    const sprint = smooth(3.2, 6.6, dog.speed);
    this.fast += (sprint - this.fast) * ease(sprint > this.fast ? 2.6 : 1.8, dt);

    // drift round behind a moving dog, unless the player is looking around
    const gap = wrap(heading - this.yaw), free = smooth(.5, 1.5, this.idle);
    this.yaw = wrap(this.yaw + Math.sin(gap) * free * smooth(.3, 2, dog.speed) * lerp(1.5, 2.5, this.fast) * dt);
    this.pitch += (REST - this.pitch) * ease(1.1 * free * smooth(.5, 2, dog.speed), dt);

    this.at.x += (x - this.at.x) * ease(34, dt); this.at.z += (z - this.at.z) * ease(34, dt);
    this.at.y += (y + .66 - this.at.y) * ease(9, dt);

    if (looking || dog.speed > .3 || !dog.grounded) this.show = null;
    if (this.show !== null) this.yaw = wrap(this.yaw + clamp(wrap(this.show - this.yaw) * ease(4.5, dt), -3.6 * dt, 3.6 * dt));

    const yaw = this.yaw, base = this.pitch, want = lerp(2.55, 2.95, this.fast), from = this.at;
    const cast = p => { this.dir.set(-Math.sin(yaw) * Math.cos(p), Math.sin(p), -Math.cos(yaw) * Math.cos(p)); const free = this.physics.castCamera({ x: from.x, y: from.y, z: from.z }, this.dir, want); return this.physics.leaves ? this.physics.leaves.room(from, this.dir, free) : free; };

    // something close behind? rise and look over the dog's back instead of squeezing in
    let up = 0;
    // A place among leaves counts for less, so from inside a bush she is seen from above it.
    const worth = p => { const r = cast(p), L = this.physics.leaves; return r - (L?.has(from.x + this.dir.x * r, from.y + this.dir.y * r, from.z + this.dir.z * r) ? 1.3 : 0); };
    { let best = worth(base); for (const more of [.35, .7, 1.0]) { if (best > 1.9 || base + more > 1.35) break; const r = worth(base + more); if (r > best + .25) { best = r; up = more; } } }
    this.over += (up - this.over) * ease(up > this.over ? 7 : 2.2, dt);
    const pitch = Math.min(1.38, base + this.over), free1 = cast(pitch);
    const room = this.wanted = Math.max(.1, free1 - .03);
    this.room = room < this.room ? lerp(this.room, room, ease(40, dt)) : this.room + (room - this.room) * ease(3.2, dt);
    if (this.room > room) this.room = Math.min(this.room, room + .1);
    this.pos.copy(from).addScaledVector(this.dir, this.room);

    // Stay well off the ground, and when pressed against a wall rise a little so the dog stays in view. Never up into something.
    const tight = 1 - smooth(.6, 1.7, this.room), down = this.physics.castCamera(this.pos, DOWN, CLEAR) + EYE;
    const need = Math.max(0, CLEAR - down) + tight * .22;
    this.lift += (need - this.lift) * ease(need > this.lift ? 26 : 5, dt);
    if (this.lift > .005) this.pos.y += Math.min(this.lift, Math.max(0, this.physics.castCamera(this.pos, UP, this.lift + .05) - .05));
    this.pos.y = Math.max(this.pos.y, this.terrain.ground(this.pos.x, this.pos.z) + .2);

    this.shake *= 1 - ease(9, dt);
    const q = this.shake * .035;
    this.pos.x += Math.sin(this.time * 61) * q; this.pos.y += Math.sin(this.time * 53 + 1) * q;
    this.cam.position.copy(this.pos);
    this.aim.copy(from).addScaledVector(this.dir, -1.4); this.aim.y = from.y + .20 - pitch * .75 - tight * .1;
    this.cam.lookAt(this.aim);
    const fov = lerp(54, 61, this.fast);
    if (Math.abs(fov - this.cam.fov) > .02) { this.cam.fov = fov; this.cam.updateProjectionMatrix(); }
  }
}
