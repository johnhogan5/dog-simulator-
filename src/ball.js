// A tennis ball with real bounce. Run over it to grab it, let go to toss it ahead, or have a new one thrown.
import * as THREE from '../vendor/three/three.module.js';
import { BALL_RADIUS } from './physics.js';
import { surfaceAt } from './surfaces.js';
import { clamp, ease, rand, wrap } from './util.js';

const REACH = .5, BUTTON_REACH = 1.35;

function felt() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#d3ea3a'; g.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 2600; i++) { g.fillStyle = Math.random() < .5 ? 'rgba(255,255,190,.25)' : 'rgba(120,150,20,.22)'; g.fillRect(Math.random() * 256, Math.random() * 128, 2, 1); }
  g.strokeStyle = '#fbfdf0'; g.lineWidth = 6; g.beginPath();
  for (let x = -4; x <= 260; x += 4) { const y = 64 + Math.sin(x / 256 * Math.PI * 4) * 36; x < 0 ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class TennisBall {
  constructor(scene, physics, terrain, x, z) {
    this.physics = physics; this.terrain = terrain; this.held = false; this.armed = true; this.t = 0; this.events = [];
    this.body = physics.makeBall(x, terrain.ground(x, z) + BALL_RADIUS + .02, z);
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS * 1.12, 20, 14), new THREE.MeshLambertMaterial({ map: felt(), emissive: '#3a4400' }));
    this.mesh.frustumCulled = false; scene.add(this.mesh);
    this.pos = new THREE.Vector3(x, terrain.ground(x, z) + BALL_RADIUS, z); this.prev = this.pos.clone(); this.lastV = new THREE.Vector3(); this.mix = 0;
    this.mouthAt = new THREE.Vector3(); this.quiet = 0;
  }

  distance(dog) { return Math.hypot(this.pos.x - dog.pos.x, this.pos.z - dog.pos.z); }
  mouthGap(dog) {
    const h = dog.heading; return Math.hypot(this.pos.x - dog.pos.x - Math.sin(h) * .5, this.pos.z - dog.pos.z - Math.cos(h) * .5);
  }
  high(dog) { const d = this.pos.y - dog.pos.y; return d > 1.15 || d < -.45; }
  // what the ball button would do now
  action(dog) { return this.held ? 'Drop' : this.mouthGap(dog) < BUTTON_REACH && !this.high(dog) ? 'Grab' : 'Throw'; }

  press(dog, yaw) {
    const a = this.action(dog);
    if (a === 'Drop') this.drop(dog); else if (a === 'Grab') this.grab(); else this.throw(dog, yaw);
    return a;
  }

  grab() {
    this.held = true; this.mix = 0; this.body.setEnabled(false); this.events.push({ type: 'grab' });
  }

  drop(dog) {
    this.held = false; this.armed = false; this.t = 0; this.quiet = .1;
    const h = dog.heading, s = Math.sin(h), c = Math.cos(h), fast = clamp(dog.speed / 7, 0, 1);
    // never let go of it inside a wall
    let p = this.mouthAt.clone(); const from = { x: dog.pos.x, y: p.y, z: dog.pos.z };
    if (!this.physics.clearLine(from, { x: p.x + s * .12, y: p.y, z: p.z + c * .12 })) p.set(from.x, p.y, from.z);
    this.place(p); this.body.setLinvel({ x: dog.vx * 1.15 + s * (.5 + fast * 2), y: .4 + fast * 2 + Math.max(0, dog.vy) * .6, z: dog.vz * 1.15 + c * (.5 + fast * 2) }, true);
    this.body.setAngvel({ x: c * 14, y: 0, z: -s * 14 }, true); this.events.push({ type: 'drop' });
  }

  // Thrown from behind and above the dog, over its head, to open ground in front.
  throw(dog, yaw) {
    const T = this.terrain, eye = { x: dog.pos.x, y: dog.pos.y + 1, z: dog.pos.z }; let spot = null;
    search: for (const far of [11, 9, 7, 5, 3.5]) for (const turn of [0, .3, -.3, .65, -.65, 1.1, -1.1, 1.7, -1.7, 2.4, -2.4, 3.1]) {
      const a = yaw + turn, x = dog.pos.x + Math.sin(a) * far, z = dog.pos.z + Math.cos(a) * far;
      let open = true; for (let i = 0; i < 8 && open; i++) open = !T.isSolid(x + Math.cos(i * .785) * .45, z + Math.sin(i * .785) * .45);
      const y = T.ground(x, z); if (!open || T.inBush(x, z) || Math.abs(y - dog.pos.y) > 3) continue;
      if (!this.physics.clearLine(eye, { x, y: Math.max(y, dog.pos.y) + 1, z })) continue;
      spot = { x, y, z, a, far }; break search;
    }
    if (!spot) spot = { x: dog.pos.x + Math.sin(yaw), y: dog.pos.y, z: dog.pos.z + Math.cos(yaw), a: yaw, far: 1 };
    const back = Math.min(1.2, this.physics.castCamera(eye, { x: -Math.sin(spot.a), y: 0, z: -Math.cos(spot.a) }, 1.4));
    const p = new THREE.Vector3(dog.pos.x - Math.sin(spot.a) * back, dog.pos.y + 1.5, dog.pos.z - Math.cos(spot.a) * back);
    const time = .55 + spot.far * .055;
    this.place(p); this.body.setLinvel({ x: (spot.x - p.x) / time, y: (spot.y - p.y) / time + 4.905 * time, z: (spot.z - p.z) / time }, true);
    this.body.setAngvel({ x: rand(-20, 20), y: rand(-20, 20), z: rand(-20, 20) }, true);
    this.held = false; this.armed = true; this.t = 0; this.quiet = .1; this.events.push({ type: 'throw' });
  }

  place(p) {
    this.body.setEnabled(true); this.body.setTranslation(p, true); this.pos.copy(p); this.prev.copy(p); this.lastV.set(0, 0, 0);
  }

  // After each physics step.
  update(dog, dt) {
    this.t += dt; this.quiet -= dt; this.prev.copy(this.pos);
    if (this.held) return;
    const p = this.body.translation(), v = this.body.linvel(), T = this.terrain; this.pos.set(p.x, p.y, p.z);
    const hit = Math.hypot(v.x - this.lastV.x, v.y - this.lastV.y + 9.81 * dt, v.z - this.lastV.z);
    if (hit > .7 && this.quiet <= 0) { this.events.push({ type: 'bounce', hit }); this.quiet = .05; }
    this.lastV.set(v.x, v.y, v.z);

    // grass and bushes slow it, and it can never fall through the world
    const g = T.ground(p.x, p.z), rolling = p.y < g + BALL_RADIUS + .03;
    this.body.setLinearDamping(T.inBush(p.x, p.z) && p.y < g + 1 ? 4 : rolling ? (surfaceAt(p.x, p.z) === 'grass' ? 1.3 : .6) : .12);
    if (p.y < g - .35 || !Number.isFinite(p.y)) { this.body.setTranslation({ x: p.x, y: g + .1, z: p.z }, true); this.body.setLinvel({ x: 0, y: 0, z: 0 }, true); }

    this.creep = rolling && Math.hypot(v.x, v.y, v.z) < .35 ? (this.creep || 0) + dt : 0;
    if (this.creep > .5) { this.body.setLinvel({ x: 0, y: 0, z: 0 }, false); this.body.setAngvel({ x: 0, y: 0, z: 0 }, false); this.body.sleep(); this.creep = 0; }

    const gap = this.mouthGap(dog);
    if (!this.armed && gap > 1.1) this.armed = true;
    if (this.armed && this.t > .45 && gap < REACH && !this.high(dog)) this.grab();
  }

  // Each drawn frame. mouth is the point between the dog's teeth.
  draw(mouth, alpha, dt) {
    mouth.getWorldPosition(this.mouthAt);
    if (this.held) {
      this.mix += (1 - this.mix) * ease(22, dt); if (this.mix > .98) this.mix = 1;
      this.mesh.position.lerpVectors(this.pos, this.mouthAt, this.mix); if (this.mix === 1) this.pos.copy(this.mouthAt);
    } else {
      this.mesh.position.lerpVectors(this.prev, this.pos, alpha); const r = this.body.rotation(); this.mesh.quaternion.set(r.x, r.y, r.z, r.w);
    }
  }
}
