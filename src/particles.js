// Clods, blades of grass, dust and leaves. Two pools, two draw calls.
import * as THREE from '../vendor/three/three.module.js';
import { rand, TAU } from './util.js';

const BITS = 320, PUFFS = 70;
const CLOD = [.022, .016, .026];
const LOOKS = {
  grass: { bits: ['#6f9a3c', '#88b04c', '#557d2e'], shape: [.008, .058, .006], clod: ['#5a4128', '#3f2d1c'], puff: null },
  mulch: { bits: ['#2c211b', '#443327', '#1f1814'], shape: [.022, .02, .03], puff: '#5b4a3c' },
  stone: { bits: ['#b9b2a8'], shape: [.008, .008, .008], puff: '#d8d2c8' },
  driveway: { bits: ['#77777c'], shape: [.008, .008, .008], puff: '#a5a5aa' },
  leaf: { bits: ['#4d7a35', '#6c9a49', '#3b6229', '#86ab5c'], shape: [.03, .004, .045], puff: null },
};

export class Particles {
  constructor(scene, terrain) {
    this.terrain = terrain; this.nextBit = 0; this.nextPuff = 0;
    this.bits = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), BITS);
    this.b = Array.from({ length: BITS }, () => ({ life: 0 }));

    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const g = cv.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,.9)'); r.addColorStop(.45, 'rgba(255,255,255,.42)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    const geo = new THREE.PlaneGeometry(1, 1);
    this.fade = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS), 1); geo.setAttribute('fade', this.fade);
    const mat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false });
    mat.onBeforeCompile = s => {
      s.vertexShader = 'attribute float fade; varying float vFade;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = fade;');
      s.fragmentShader = 'varying float vFade;\n' + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= vFade;');
    };
    this.puffs = new THREE.InstancedMesh(geo, mat, PUFFS); this.p = Array.from({ length: PUFFS }, () => ({ life: 0 }));
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.v = new THREE.Vector3(); this.s = new THREE.Vector3(); this.c = new THREE.Color();
    for (const x of [this.bits, this.puffs]) {
      x.frustumCulled = false; x.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      const n = x === this.bits ? BITS : PUFFS; this.m.makeScale(0, 0, 0);
      for (let i = 0; i < n; i++) { x.setMatrixAt(i, this.m); x.setColorAt(i, this.c.set('#fff')); }
      scene.add(x);
    }
    this.puffs.renderOrder = 5;
  }

  // Throw bits from a spot. (dx, dz) is the way they fly, up is how high.
  kick(surface, x, y, z, dx, dz, count, up, spread = .7) {
    const L = LOOKS[surface];
    for (let i = 0; i < count; i++) {
      const n = this.nextBit = (this.nextBit + 1) % BITS, b = this.b[n], k = rand(.35, 1.1), dirt = L.clod && Math.random() < .4, colors = dirt ? L.clod : L.bits;
      Object.assign(b, { x: x + rand(-.04, .04), y: y + .02, z: z + rand(-.04, .04), vx: dx * k + rand(-spread, spread), vz: dz * k + rand(-spread, spread), vy: up * rand(.4, 1.15),
        rx: rand(0, TAU), ry: rand(0, TAU), sx: rand(-14, 14), sy: rand(-14, 14), life: rand(.45, .95), size: rand(.7, 1.5), shape: dirt ? CLOD : L.shape, drag: surface === 'leaf' ? 3 : .8, fall: surface === 'leaf' ? 3.5 : 9.8, floor: y });
      this.bits.setColorAt(n, this.c.set(colors[Math.floor(Math.random() * colors.length)])); this.bits.instanceColor.needsUpdate = true;
    }
  }
  puff(surface, x, y, z, dx, dz, count, size) {
    const L = LOOKS[surface]; if (!L.puff) return;
    for (let i = 0; i < count; i++) {
      const n = this.nextPuff = (this.nextPuff + 1) % PUFFS, t = rand(.35, .7);
      Object.assign(this.p[n], { x: x + rand(-.06, .06), y: y + .05, z: z + rand(-.06, .06), vx: dx * rand(.2, .6) + rand(-.4, .4), vz: dz * rand(.2, .6) + rand(-.4, .4), vy: rand(.15, .5), life: t, full: t, size: size * rand(.7, 1.3) });
      this.puffs.setColorAt(n, this.c.set(L.puff)); this.puffs.instanceColor.needsUpdate = true;
    }
  }

  update(dt, camera) {
    let any = false;
    for (let i = 0; i < BITS; i++) {
      const b = this.b[i]; if (b.life <= 0) continue; any = true;
      b.life -= dt; b.vy -= b.fall * dt; const d = Math.max(0, 1 - b.drag * dt); b.vx *= d; b.vz *= d;
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.rx += b.sx * dt; b.ry += b.sy * dt;
      if (b.y < b.floor + .008 && b.vy < 0) {
        const g = this.terrain.ground(b.x, b.z); if (g <= b.y + .05 && b.y > g + .01) b.floor = g;
        else { b.y = b.floor + .008; b.vy *= -.25; b.vx *= .5; b.vz *= .5; b.sx *= .4; b.sy *= .4; }
      }
      const k = b.life <= 0 ? 0 : Math.min(1, b.life * 6) * b.size;
      this.m.compose(this.v.set(b.x, b.y, b.z), this.q.setFromEuler(this.e.set(b.rx, b.ry, 0)), this.s.set(b.shape[0] * k, b.shape[1] * k, b.shape[2] * k));
      this.bits.setMatrixAt(i, this.m);
    }
    if (any) this.bits.instanceMatrix.needsUpdate = true;
    any = false;
    for (let i = 0; i < PUFFS; i++) {
      const p = this.p[i]; if (p.life <= 0) continue; any = true;
      p.life -= dt; const d = Math.max(0, 1 - 3 * dt); p.vx *= d; p.vz *= d; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const t = Math.max(0, p.life / p.full), k = p.life <= 0 ? 0 : p.size * (1.6 - t);
      this.m.compose(this.v.set(p.x, p.y, p.z), camera.quaternion, this.s.set(k, k, k)); this.puffs.setMatrixAt(i, this.m); this.fade.setX(i, t * .5);
    }
    if (any) { this.puffs.instanceMatrix.needsUpdate = true; this.fade.needsUpdate = true; }
  }
}
