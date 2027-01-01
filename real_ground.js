// Real grass blades and real mulch chips, growing out of the ground in house_and_yard.glb.
// They are only for looks: nothing here is solid, and the ground underneath is unchanged.
//
//   import * as THREE from './vendor/three/three.module.js';
//   import { RealGround } from './real_ground.js';
//   const cover = new RealGround(THREE, scene, place);      // place: the scene loaded from house_and_yard.glb
//   cover.update(dt, camera, dog.pos);                      // every frame, after the camera has moved
//   cover.setAmount(0.6);                                   // 0 to 1, for a slow phone. 0 turns it off
//
// Blades stand only near the camera and shrink away with distance, so nothing pops. They part around Ro and lean in the wind.
// Color comes from the ground under each blade. The light comes from real_light.js.

const CHUNK = 2, BIN = 1, CLOSE = 1.2;      // meters. Nearer than CLOSE the blades are curved, past it they are plain slivers

const LAYERS = [
  { kind: 'grass', parts: ['ground_grass', 'beyond_grass'], per: 230, near: 2.2, far: 12.5, floor: .16 },
  { kind: 'weeds', parts: ['ground_side'], per: 210, near: 2.2, far: 9, floor: .10 },
  { kind: 'mulch', parts: ['ground_mulch'], per: 220, near: 2., far: 9.5, floor: .08 },
];

function seeded(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// one tuft: a few bent blades. position: middle line of the blade, side: how wide and which way, up: 0 at the root, 1 at the tip
function tuft(THREE, plain, blades, tall, wide, spread, seed) {
  const r = seeded(seed);
  const pos = [], side = [], up = [], idx = [];
  for (let b = 0; b < blades; b++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * spread, x = Math.cos(a) * d, z = Math.sin(a) * d, turn = r() * 6.283, h = tall * (.62 + r() * .55), lean = h * (.12 + r() * .55), w = wide * (.75 + r() * .5);
    const fx = Math.cos(turn), fz = Math.sin(turn), at = pos.length / 3, shade = (r() - .5) * .5;
    for (const [t, k] of plain ? [[0, 1.25], [1, 0]] : [[0, 1], [.52, .82], [1, 0]]) for (const s of k ? [-1, 1] : [0]) {
      pos.push(x + fx * lean * t * t, h * t * (1 - .12 * t) - (t ? 0 : .012), z + fz * lean * t * t); side.push(-fz * w * k * s / 2, fx * w * k * s / 2, shade); up.push(t);
    }
    if (plain) idx.push(at, at + 1, at + 2); else idx.push(at, at + 1, at + 3, at, at + 3, at + 2, at + 2, at + 3, at + 4);
  }
  return shape(THREE, pos, side, up, idx);
}
// one chip of shredded wood: a flat splinter with a top and two sides
function chip(THREE) {
  const pos = [], side = [], up = [], idx = [], L = .5, W = .5;
  const put = (x, y, z, t) => { pos.push(x, y, z); side.push(0, 0, 0); up.push(t); };
  const top = [[-L, 1, -W * .7], [L * .92, 1, -W], [L, 1, W * .55], [-L * .85, 1, W]], low = top.map(([x, , z]) => [x * 1.04, -1.2, z * 1.25]);
  top.forEach(p => put(...p, 1)); idx.push(0, 2, 1, 0, 3, 2);
  for (const [i, j] of [[0, 1], [2, 3], [1, 2], [3, 0]]) { const at = pos.length / 3; put(...top[i], .55); put(...top[j], .55); put(...low[i], 0); put(...low[j], 0); idx.push(at, at + 1, at + 2, at + 1, at + 3, at + 2); }
  return shape(THREE, pos, side, up, idx);
}
function shape(THREE, pos, side, up, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('aSide', new THREE.BufferAttribute(new Float32Array(side), 3));
  g.setAttribute('aUp', new THREE.BufferAttribute(new Float32Array(up), 1)); g.setIndex(idx); return g;
}

const HEAD = `attribute vec3 aSide; attribute float aUp; attribute vec4 aAt; attribute vec4 aTint;
uniform float uTime, uKeepNear, uKeepFar, uFloor, uAmount; uniform vec3 uDog; varying vec3 vGround;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float patch2(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
`;
const PLACE = {
  blade: `
      vec3 root = aAt.xyz; float away = distance(root, cameraPosition), h1 = hash(root.xz), h2 = hash(root.zx + 3.1), open = floor(aAt.w) / 60., turn = fract(aAt.w) * 6.2832;
      float keep = uAmount * mix(1., uFloor, smoothstep(uKeepNear, uKeepFar * .72, away)) * (1. - smoothstep(uKeepFar * .72, uKeepFar, away));
      float size = clamp((keep - aTint.w) * 7., 0., 1.) * (.78 + .44 * h1), c = cos(turn), s = sin(turn);
      // the back lawn has clover in it: low, broad, a fresher green, in patches
      float clover = smoothstep(.50, .66, patch2(root.xz * .85) * .65 + patch2(root.zx * 2.3 + 9.) * .35) * smoothstep(-18.5, -21., root.z) * step(h2, .8);
      vec3 p = position; p.xz += aSide.xy * (1. + away * .30 + clover * 2.6); p *= size; p.y *= 1. - .48 * clover; p.xz = mat2(c, s, -s, c) * p.xz;
      float bend = aUp * aUp, gust = .5 + .5 * sin(uTime * .8 + root.x * .55 + root.z * .35);
      p.x += bend * size * (.010 * gust + .006 * sin(uTime * 2.7 + root.x * 3. + h1 * 5.)); p.z += bend * size * .006 * sin(uTime * 2.2 + root.z * 3. + h2 * 5.);
      vec2 off = root.xz - uDog.xz; float d = length(off) + .001, press = smoothstep(.34, .08, d) * step(abs(root.y - uDog.y), .3);
      p.xz += off / d * press * aUp * .05; p.y *= 1. - .72 * press;
      transformed = root + p;
      vGround = aTint.rgb * aTint.rgb * mix(.52, 1.48, aUp) * (1. + aSide.z * 1.3 + (h2 - .5) * .36) * mix(vec3(1.), vec3(1.16, 1.03, .78), step(.90, h1)) * mix(.62, 1., smoothstep(.12, .46, d));
      #ifdef REAL_LIGHT
        vGround *= vec3(.80, .94, .86) * mix(vec3(1.), vec3(.98, 1.20, .80), clover); vGround *= bladeLight(root, aUp, open, (h1 - .5) * .5 + aSide.z * .3);
      #endif`,
  chip: `
      vec3 root = aAt.xyz; float away = distance(root, cameraPosition), h1 = hash(root.xz), h2 = hash(root.zx + 3.1), h3 = hash(root.xz + 7.7), open = floor(aAt.w) / 60., turn = fract(aAt.w) * 6.2832;
      float keep = uAmount * mix(1., uFloor, smoothstep(uKeepNear, uKeepFar * .72, away)) * (1. - smoothstep(uKeepFar * .72, uKeepFar, away));
      float size = clamp((keep - aTint.w) * 7., 0., 1.), c = cos(turn), s = sin(turn);
      vec3 p = position * vec3(mix(.032, .090, h1 * h1), mix(.003, .006, h2), mix(.009, .021, h3)) * size;
      float t1 = (h2 - .5) * .75, t2 = (h3 - .5) * .8;
      p = vec3(p.x * cos(t1) - p.y * sin(t1), p.x * sin(t1) + p.y * cos(t1), p.z); p = vec3(p.x, p.y * cos(t2) - p.z * sin(t2), p.y * sin(t2) + p.z * cos(t2));
      p.xz = mat2(c, s, -s, c) * p.xz; float d = distance(root.xz, uDog.xz);
      transformed = root + p + vec3(0., (.004 + .012 * h1) * size, 0.);
      vec3 wood = h3 < .22 ? vec3(.62, .60, .62) : h3 < .60 ? vec3(1.10, 1., .94) : h3 < .90 ? vec3(1.60, 1.36, 1.16) : vec3(2.15, 1.85, 1.55);
      vGround = aTint.rgb * aTint.rgb * wood * mix(.38, 1.12, aUp) * (.85 + .3 * h2) * mix(.62, 1., smoothstep(.12, .46, d));
      #ifdef REAL_LIGHT
        vGround *= bladeLight(root, 0., open, (h2 - .5) * .7);
      #endif`,
};

export class RealGround {
  constructor(THREE, scene, place, { amount = 1 } = {}) {
    this.T = THREE; this.amount = amount; this.group = new THREE.Group(); this.group.name = 'grass_and_mulch'; scene.add(this.group);
    this.shared = { uTime: { value: 0 }, uDog: { value: new THREE.Vector3(0, -99, 0) }, uAmount: { value: amount } };
    this.eye = new THREE.Vector3(); this.layers = [];
    const grass = [6, .070, .0060, .055, 5], weeds = [6, .085, .0062, .07, 9], wood = chip(THREE);
    const shapes = { grass: [tuft(THREE, false, ...grass), tuft(THREE, true, ...grass)], weeds: [tuft(THREE, false, ...weeds), tuft(THREE, true, ...weeds)], mulch: [wood] };
    for (const l of LAYERS) {
      const parts = l.parts.map(n => place.getObjectByName(n)).filter(Boolean); if (!parts.length) continue;
      this.layers.push({ ...l, shape: shapes[l.kind], material: this.paint(l), bins: this.sort(parts), chunks: new Map() });
    }
  }

  setAmount(k) { this.amount = Math.max(0, Math.min(1, k)); this.shared.uAmount.value = this.amount; this.group.visible = this.amount > 0; }

  paint(l) {
    const code = PLACE[l.kind === 'mulch' ? 'chip' : 'blade'], m = new this.T.MeshBasicMaterial({ side: this.T.DoubleSide }), own = { uKeepNear: { value: l.near }, uKeepFar: { value: l.far }, uFloor: { value: l.floor } };
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.shared, own);
      s.vertexShader = HEAD + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + code);
      s.fragmentShader = 'varying vec3 vGround;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n      diffuseColor.rgb *= vGround;');
    };
    m.customProgramCacheKey = () => 'ground_' + (l.kind === 'mulch' ? 'chip' : 'blade'); return m;
  }

  // Every ground triangle, listed by the square meter it lies in.
  sort(parts) {
    const bins = new Map(), tris = [];
    for (const o of parts) {
      o.updateWorldMatrix(true, false);
      const g = o.geometry, P = g.attributes.position, C = g.attributes.color, I = g.index.array, v = new this.T.Vector3(), n = P.count, at = new Float32Array(n * 3), beyond = o.name.startsWith('beyond');
      const mean = o.material.userData.mean || [.09, .16, .035], max = C.normalized ? { Uint8Array: 255, Uint16Array: 65535 }[C.array.constructor.name] || 1 : 1;
      for (let i = 0; i < n; i++) v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld).toArray(at, i * 3);
      for (let i = 0; i < I.length; i += 3) {
        const a = I[i], b = I[i + 1], c = I[i + 2], ax = at[a * 3], az = at[a * 3 + 2], bx = at[b * 3], bz = at[b * 3 + 2], cx = at[c * 3], cz = at[c * 3 + 2], area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
        if (Math.abs(area) < 1e-6) continue;
        const t = { ax, az, bx, bz, cx, cz, area, y: [at[a * 3 + 1], at[b * 3 + 1], at[c * 3 + 1]], col: [a, b, c].map(k => [0, 1, 2].map(j => C.array[k * C.itemSize + j] / max * mean[j]).concat(C.itemSize > 3 ? C.array[k * C.itemSize + 3] / max : 1)) }, id = tris.push(t) - 1;
        const x0 = Math.max(-26, Math.min(ax, bx, cx)), x1 = Math.min(26, Math.max(ax, bx, cx)), z0 = Math.max(-45, Math.min(az, bz, cz)), z1 = Math.min(26, Math.max(az, bz, cz));
        if (beyond && (x1 - x0 < 0 || z1 - z0 < 0)) continue;
        for (let i = Math.floor(x0 / BIN); i <= Math.floor(x1 / BIN); i++) for (let j = Math.floor(z0 / BIN); j <= Math.floor(z1 / BIN); j++) { const k = i * 4096 + j; let q = bins.get(k); if (!q) bins.set(k, q = []); q.push(id); }
      }
    }
    return { bins, tris };
  }

  // Fill one square, on a shaken grid so it is even but never in rows.
  grow(l, i, j) {
    const { bins, tris } = l.bins, r = seeded(i * 7919 + j * 104729 + l.per), step = 1 / Math.sqrt(l.per), n = Math.ceil(CHUNK / step), at = [], tint = [];
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
      const x = i * CHUNK + (a + r()) * step, z = j * CHUNK + (b + r()) * step; if (x >= (i + 1) * CHUNK || z >= (j + 1) * CHUNK) continue;
      const q = bins.get(Math.floor(x / BIN) * 4096 + Math.floor(z / BIN)); if (!q) continue;
      for (const id of q) {
        const t = tris[id], u = ((x - t.ax) * (t.cz - t.az) - (t.cx - t.ax) * (z - t.az)) / t.area, v = ((t.bx - t.ax) * (z - t.az) - (x - t.ax) * (t.bz - t.az)) / t.area, w = 1 - u - v;
        if (u < 0 || v < 0 || w < 0) continue;
        at.push([x, t.y[0] * w + t.y[1] * u + t.y[2] * v, z, Math.floor(60 * Math.min(1, t.col[0][3] * w + t.col[1][3] * u + t.col[2][3] * v)) + r() * .999]); tint.push([0, 1, 2].map(k => Math.sqrt(Math.max(0, t.col[0][k] * w + t.col[1][k] * u + t.col[2][k] * v)))); break;
      }
    }
    const count = at.length; if (!count) return null;
    const order = at.map((_, k) => k); for (let k = count - 1; k > 0; k--) { const o = Math.floor(r() * (k + 1)); [order[k], order[o]] = [order[o], order[k]]; }
    const A = new Float32Array(count * 4), C = new Uint8Array(count * 4), T = this.T; let low = 1e9, high = -1e9;
    order.forEach((o, k) => { A.set(at[o], k * 4); for (let c = 0; c < 3; c++) C[k * 4 + c] = Math.min(255, tint[o][c] * 255); C[k * 4 + 3] = k / count * 255; low = Math.min(low, at[o][1]); high = Math.max(high, at[o][1]); });
    const aAt = new T.InstancedBufferAttribute(A, 4), aTint = new T.InstancedBufferAttribute(C, 4, true), ball = new T.Sphere(new T.Vector3((i + .5) * CHUNK, (low + high) / 2, (j + .5) * CHUNK), CHUNK * .72 + (high - low) / 2 + .1);
    const looks = l.shape.map(shape => {
      const g = new T.InstancedBufferGeometry(); for (const n of ['position', 'aSide', 'aUp']) g.setAttribute(n, shape.attributes[n]);
      g.setIndex(shape.index); g.setAttribute('aAt', aAt); g.setAttribute('aTint', aTint); g.boundingSphere = ball;
      const m = new T.Mesh(g, l.material); m.matrixAutoUpdate = false; m.visible = false; m.raycast = () => {}; this.group.add(m); return m;
    });
    return { looks, count };
  }

  update(dt, camera, dog) {
    if (this.amount <= 0) return;
    this.shared.uTime.value += dt; if (dog) this.shared.uDog.value.set(dog.x, dog.y, dog.z);
    const e = this.eye.setFromMatrixPosition(camera.matrixWorld), ease = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }; let grown = 0;
    for (const l of this.layers) {
      const R = Math.ceil(l.far / CHUNK), ci = Math.floor(e.x / CHUNK), cj = Math.floor(e.z / CHUNK), wanted = [];
      for (const c of l.chunks.values()) if (c) for (const m of c.looks) m.visible = false;
      for (let i = ci - R; i <= ci + R; i++) for (let j = cj - R; j <= cj + R; j++) {
        const dx = Math.max(i * CHUNK - e.x, 0, e.x - (i + 1) * CHUNK), dz = Math.max(j * CHUNK - e.z, 0, e.z - (j + 1) * CHUNK), d = Math.hypot(dx, dz); if (d > l.far) continue;
        wanted.push([d, i, j]);
      }
      wanted.sort((a, b) => a[0] - b[0]);
      for (const [d, i, j] of wanted) {
        const k = i * 4096 + j; let c = l.chunks.get(k);
        if (c === undefined) { if (grown >= (this.started ? 2 : 1e9)) continue; c = this.grow(l, i, j); l.chunks.set(k, c); if (c) grown++; }
        if (!c) continue;
        const keep = this.amount * (1 + (l.floor - 1) * ease((d - l.near) / (l.far * .72 - l.near))) * (1 - ease((d - l.far * .72) / (l.far * .28)));
        if (keep < .004) continue;
        const m = c.looks[d < CLOSE ? 0 : c.looks.length - 1]; m.visible = true; m.geometry.instanceCount = Math.min(c.count, Math.ceil(c.count * keep) + 1);
      }
    }
    this.started = true;
  }

  get triangles() { let n = 0; for (const o of this.group.children) if (o.visible) n += o.geometry.instanceCount * o.geometry.index.count / 3; return n; }
}
