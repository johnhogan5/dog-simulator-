// Follows the dog from behind. Swings round gently on its own, eases back at a sprint, never enters walls or ground.
import * as THREE from '../vendor/three/three.module.js';
import { clamp, ease, lerp, smooth, wrap } from './util.js';

const REST = .20;       // how far down the camera looks when left alone

export class FollowCamera {
  constructor(camera, physics, terrain) {
    this.cam = camera; this.physics = physics; this.terrain = terrain;
    this.yaw = 0; this.pitch = REST; this.idle = 9; this.room = 2.6; this.fast = 0; this.shake = 0;
    this.at = new THREE.Vector3(); this.dir = new THREE.Vector3(); this.aim = new THREE.Vector3(); this.pos = new THREE.Vector3();
    this.intro = 1; this.over = 0; this.time = 0;
  }
  snap(x, y, z, yaw) { this.at.set(x, y + .66, z); this.yaw = yaw; }

  look(dx, dy) {
    this.yaw = wrap(this.yaw - dx); this.pitch = clamp(this.pitch + dy, -.32, 1.1); this.idle = 0;
  }

  update(dog, x, y, z, heading, looking, playing, dt) {
    this.time += dt; this.idle = looking ? 0 : this.idle + dt;
    const sprint = smooth(3.2, 6.6, dog.speed);
    this.fast += (sprint - this.fast) * ease(sprint > this.fast ? 2.6 : 1.8, dt);

    // drift round behind a moving dog, unless the player is looking around
    const gap = wrap(heading - this.yaw), free = smooth(.5, 1.5, this.idle);
    this.yaw = wrap(this.yaw + Math.sin(gap) * free * smooth(.3, 2, dog.speed) * lerp(1.5, 2.5, this.fast) * dt);
    this.pitch += (REST - this.pitch) * ease(1.1 * free * smooth(.5, 2, dog.speed), dt);

    this.at.x += (x - this.at.x) * ease(34, dt); this.at.z += (z - this.at.z) * ease(34, dt);
    this.at.y += (y + .66 - this.at.y) * ease(9, dt);

    // the opening shot looks the dog in the face, then swings round behind when play starts
    this.intro += ((playing ? 0 : 1) - this.intro) * ease(playing ? 2.6 : 9, dt);
    const t = smooth(0, 1, this.intro), yaw = this.yaw + t * (2.62 + Math.sin(this.time * .22) * .16);
    const base = lerp(this.pitch, .02, t), want = lerp(lerp(2.55, 2.95, this.fast), 1.9, t), from = this.at;
    const cast = p => { this.dir.set(-Math.sin(yaw) * Math.cos(p), Math.sin(p), -Math.cos(yaw) * Math.cos(p)); return this.physics.castCamera({ x: from.x, y: from.y, z: from.z }, this.dir, want); };

    // something close behind? rise and look over the dog's back instead of squeezing in
    let up = 0;
    if (t < .5) { let best = cast(base); for (const more of [.35, .7, 1.0]) { if (best > 1.9 || base + more > 1.35) break; const r = cast(base + more); if (r > best + .25) { best = r; up = more; } } }
    this.over += (up - this.over) * ease(up > this.over ? 7 : 2.2, dt);
    const pitch = Math.min(1.38, base + this.over), free1 = cast(pitch);
    const room = Math.max(.35, free1 - .03);
    this.room = room < this.room ? lerp(this.room, room, ease(40, dt)) : this.room + (room - this.room) * ease(3.2, dt);
    if (this.room > room) this.room = Math.min(this.room, room + .1);
    this.pos.copy(from).addScaledVector(this.dir, this.room);

    this.pos.y = Math.max(this.pos.y, this.terrain.ground(this.pos.x, this.pos.z) + .18);
    // when pressed against a wall, rise a little and look down so the dog stays in view
    const tight = 1 - smooth(.6, 1.7, this.room);
    this.pos.y += tight * .22;

    this.shake *= 1 - ease(9, dt);
    const q = this.shake * .035;
    this.pos.x += Math.sin(this.time * 61) * q; this.pos.y += Math.sin(this.time * 53 + 1) * q;
    this.cam.position.copy(this.pos);
    this.aim.copy(from).addScaledVector(this.dir, -1.4); this.aim.y = lerp(from.y + .20 - pitch * .75, from.y - .02, t) - tight * .1;
    this.aim.x -= Math.cos(yaw) * t * -.42; this.aim.z += Math.sin(yaw) * t * -.42;   // title: dog sits right of the words
    this.cam.lookAt(this.aim);
    const fov = lerp(54, 61, this.fast) + t * -8;
    if (Math.abs(fov - this.cam.fov) > .02) { this.cam.fov = fov; this.cam.updateProjectionMatrix(); }
  }
}
