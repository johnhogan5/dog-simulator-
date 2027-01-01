// Bones hidden round the yard, one near each named spot in world.json. Run over one to find it.
import * as THREE from '../vendor/three/three.module.js';
import { STEP_UP } from './terrain.js';
import { TAU } from './util.js';

const REACH = .62, NOSE = .4, POP = .45, SEEN = 32;       // SEEN: further off than this they are not drawn

// Near each spot, the most tucked-away place she can walk straight to. The same places every time.
export function hidingPlaces(terrain) {
  const T = terrain, spots = Object.values(T.spots), start = T.spots.front_lawn, out = [];
  const room = (x, z) => { for (let i = 0; i < 8; i++) if (T.isSolid(x + Math.cos(i * .785) * .32, z + Math.sin(i * .785) * .32)) return false; return !T.inBush(x, z); };
  const walk = (a, x, z) => {
    const long = Math.hypot(x - a[0], z - a[2]), n = Math.ceil(long / .08); let y = T.ground(a[0], a[2]);
    for (let i = 1; i <= n; i++) { const px = a[0] + (x - a[0]) * i / n, pz = a[2] + (z - a[2]) * i / n, h = T.ground(px, pz); if (!room(px, pz) || Math.abs(h - y) > STEP_UP - .05) return false; y = h; }
    return true;
  };
  const tucked = (x, z) => { let n = 0; for (let i = 0; i < 16; i++) for (const r of [.6, .9]) { const px = x + Math.cos(i * TAU / 16) * r, pz = z + Math.sin(i * TAU / 16) * r; if (T.isSolid(px, pz) || T.inBush(px, pz)) n++; } return n; };
  for (const s of spots) {
    let best = null, most = -1;
    for (let r = .6; r < 3.2; r += .2) for (let i = 0; i < 24; i++) {
      const x = s[0] + Math.cos(i * TAU / 24) * r, z = s[2] + Math.sin(i * TAU / 24) * r;
      if (Math.hypot(x - start[0], z - start[2]) < 2.4 || out.some(o => Math.hypot(x - o.x, z - o.z) < 1.8) || !walk(s, x, z)) continue;
      const k = tucked(x, z) + r * .4; if (k > most) { most = k; best = { x, y: T.ground(x, z), z }; }
    }
    out.push(best || { x: s[0], y: T.ground(s[0], s[2]), z: s[2] });
  }
  return out;
}

// Is she on it? Her nose or her body will do.
export const finds = (dog, p) => {
  const d = dog.pos, nx = d.x + Math.sin(dog.heading) * NOSE, nz = d.z + Math.cos(dog.heading) * NOSE;
  return Math.min(Math.hypot(p.x - d.x, p.z - d.z), Math.hypot(p.x - nx, p.z - nz)) < REACH && Math.abs(p.y - d.y) < .5;
};

function boneShape() {
  const s = new THREE.Shape(), w = .075, r = .036, t = .02, e = Math.asin(t / r);       // two knobs at each end of a bar
  s.moveTo(-w, t); s.lineTo(w, t);
  s.absarc(w + .012, t + .016, r, Math.PI + e * .4, -Math.PI / 4, true); s.absarc(w + .012, -t - .016, r, Math.PI / 4, Math.PI - e * .4, true);
  s.lineTo(-w, -t);
  s.absarc(-w - .012, -t - .016, r, e * .4, Math.PI * .75, true); s.absarc(-w - .012, t + .016, r, Math.PI * 1.25, -e * .4, true);
  return new THREE.ExtrudeGeometry(s, { depth: .018, bevelEnabled: true, bevelThickness: .013, bevelSize: .01, bevelSegments: 2, curveSegments: 7 }).translate(0, 0, -.009).scale(1.35, 1.35, 1.35);
}

export class Bones {
  constructor(scene, terrain) {
    this.places = hidingPlaces(terrain); this.found = 0; this.time = 0; this.group = new THREE.Group(); scene.add(this.group);
    const g = boneShape(), m = new THREE.MeshLambertMaterial({ color: '#fff1d2' });
    this.bones = this.places.map(p => { const o = new THREE.Mesh(g, m); o.position.set(p.x, p.y + .3, p.z); o.raycast = () => {}; this.group.add(o); return { o, p, gone: 0 }; });
  }
  get total() { return this.bones.length; }

  // Gives the bone she just found, if any.
  update(dog, dt, playing) {
    this.time += dt; let hit = null; const d = dog.pos;
    for (const [i, b] of this.bones.entries()) {
      if (b.gone >= POP) continue;
      const far = Math.hypot(b.p.x - d.x, b.p.z - d.z); b.o.visible = far < SEEN; if (!b.o.visible) continue;
      if (b.gone) {                       // it hops up, spins and shrinks away
        b.gone += dt; const k = Math.min(1, b.gone / POP); b.o.position.y = b.p.y + .3 + k * .55; b.o.rotation.y += dt * 16; b.o.scale.setScalar(Math.max(.001, (1 - k * k) * (1 + k))); if (k === 1) b.o.visible = false; continue;
      }
      b.o.position.y = b.p.y + .3 + Math.sin(this.time * 2.2 + i) * .04; b.o.rotation.set(.35, this.time * 1.3 + i, 0);
      if (playing && finds(dog, b.p)) { b.gone = .001; this.found++; hit = b; }
    }
    return hit;
  }
}
