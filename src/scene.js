// Loads the finished house and yard, adds a sky, and lets the leaves move. The model's own look is never touched.
import * as THREE from '../vendor/three/three.module.js';
import { GLTFLoader } from '../vendor/three/loaders/GLTFLoader.js';
import { LeafMap } from './leafmap.js';
import { lerp, smooth } from './util.js';

const HORIZON = '#cfe0ec', SKY = '#7fb0dc';

// Fetch with a true byte count for the loading bar. size: how big it is when the host does not say.
async function download(url, size, onBytes) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  if (!res.body?.getReader) { const b = await res.arrayBuffer(); onBytes(b.byteLength, b.byteLength); return b; }
  const length = +res.headers.get('content-length'), total = length && !res.headers.get('content-encoding') ? length : size;
  const parts = [], reader = res.body.getReader();
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value); got += value.length; onBytes(got, Math.max(total, got));
  }
  const all = new Uint8Array(got); let at = 0;
  for (const p of parts) { all.set(p, at); at += p.length; }
  return all.buffer;
}

const FILES = { 'house_and_yard.glb': 23166520, 'dog.glb': 3617888, 'ball.glb': 199404, 'bark1.wav': 26506, 'bark2.wav': 26152 };

// Every model and recording, by name. packed: the copy made by tools/pack.mjs, where each one is text in a .json file.
export async function fetchAll(packed, onPart) {
  const names = Object.keys(FILES), got = {}, all = {}, out = {}, grow = packed ? 4 / 3 : 1;
  const show = () => { const sum = o => names.reduce((s, n) => s + (o[n] ?? FILES[n] * grow), 0); onPart(names.reduce((s, n) => s + (got[n] || 0), 0) / sum(all)); };
  await Promise.all(names.map(async n => {
    const b = await download(packed ? n.replace(/\.\w+$/, '.json') : n, FILES[n] * grow, (g, t) => { got[n] = g; all[n] = t; show(); });
    out[n] = packed ? unpack(b) : b;
  }));
  return out;
}

// Plain image loading works under strict hosting rules, where fetching a blob: address may be refused.
class Loader extends GLTFLoader {
  constructor() { super(); this.register(parser => { parser.textureLoader = new THREE.TextureLoader(parser.options.manager); return { name: 'plain_images' }; }); }
}
// For code that wants to load a file by address when we already have its bytes.
export const loaderOf = buffer => class extends Loader { loadAsync() { return this.parseAsync(buffer, ''); } };
export const loadModel = async buffer => (await new Loader().parseAsync(buffer, '')).scene;

// The packed copy of a file is one long base64 string in quotes. Decoded straight from bytes to spare memory.
function unpack(buffer) {
  const text = new Uint8Array(buffer), key = new Uint8Array(128), end = text.lastIndexOf(34);
  [...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'].forEach((c, i) => { key[c.charCodeAt(0)] = i; });
  const pad = text[end - 1] === 61 ? text[end - 2] === 61 ? 2 : 1 : 0, out = new Uint8Array((end - 1) / 4 * 3 - pad);
  for (let i = 1, o = 0; i < end; i += 4) {
    const n = key[text[i]] << 18 | key[text[i + 1]] << 12 | key[text[i + 2]] << 6 | key[text[i + 3]];
    out[o++] = n >> 16; out[o++] = n >> 8; out[o++] = n;
  }
  return out.buffer;
}

function sky() {
  const w = 1024, h = 256, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d'), img = g.createImageData(w, h), top = new THREE.Color(SKY), low = new THREE.Color(HORIZON);
  const A = [top, low].map(c => c.clone().convertLinearToSRGB());
  const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  const noise = (x, y, wrap) => {
    const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j), a = i % wrap, b = (i + 1) % wrap;
    return lerp(lerp(hash(a, j), hash(b, j), u), lerp(hash(a, j + 1), hash(b, j + 1), u), v);
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const up = 1 - y / h, t = Math.pow(up, .55);          // 0 horizon, 1 overhead
    let n = 0, amp = .5, f = 12;
    for (let o = 0; o < 5; o++, amp *= .5, f *= 2) n += noise(x / w * f, y / h * f * .55 + o * 7, f) * amp;
    const cloud = smooth(.5, .74, n) * smooth(.03, .2, up) * .85;
    const i = (y * w + x) * 4;
    ['r', 'g', 'b'].forEach((c, k) => { img.data[i + k] = 255 * lerp(lerp(A[1][c], A[0][c], t), 1, cloud); });
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.RepeatWrapping;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(150, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2 + .02),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false }));
  dome.renderOrder = -1; dome.frustumCulled = false;
  return dome;
}

// clear: Ro's middle as the camera sees it, and whether to clear the view to her
export const leaves = { time: { value: 0 }, dog: { value: new THREE.Vector4(0, -99, 0, 0) }, clear: { value: new THREE.Vector4(0, 0, -1, 0) } };

// Whatever stands between the camera and Ro, or right against the camera, thins out like a fine mesh. Nothing in the model changes.
function clearView(s) {
  s.uniforms.uClear = leaves.clear;
  s.vertexShader = 'varying vec3 vEye;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n      vEye = mvPosition.xyz;');
  s.fragmentShader = 'uniform vec4 uClear; varying vec3 vEye;\n' + s.fragmentShader.replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
      if (uClear.w > 0.) {
        float along = dot(vEye, uClear.xyz) / max(dot(uClear.xyz, uClear.xyz), .01);
        float beside = length(vEye - uClear.xyz * along);
        float keep = max(smoothstep(.5, .85, beside), smoothstep(.92, 1.06, along));
        keep = min(keep, smoothstep(.25, .75, length(vEye)));
        if (keep < .996 && keep <= fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))))) discard;
      }`);
}
// The same for one part that shares its material with things that must not fade, such as the gate.
export function fadeAlone(part) { part.material = part.material.clone(); part.material.onBeforeCompile = clearView; part.material.customProgramCacheKey = () => 'clear'; }

function swaying(material) {
  material.onBeforeCompile = s => {
    clearView(s);
    s.uniforms.uTime = leaves.time; s.uniforms.uDog = leaves.dog;
    s.vertexShader = 'uniform float uTime; uniform vec4 uDog;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float gust = .55 + .45 * sin(uTime * .37 + position.x * .05);
      transformed.x += sin(uTime * 1.5 + position.x * 1.7 + position.z * 1.1 + position.y) * .014 * gust;
      transformed.y += sin(uTime * 1.9 + position.x * 2.3 - position.z * 1.9) * .008 * gust;
      vec2 off = position.xz - uDog.xz; float far = length(off) + .001;
      float hit = smoothstep(1.05, .15, far) * uDog.w * step(abs(position.y - uDog.y - .4), 1.1);
      transformed.xz += off / far * hit * .13;
      transformed.xyz += vec3(sin(uTime * 31. + position.y * 20.), .4 * sin(uTime * 37. + position.x * 20.), cos(uTime * 29. + position.z * 20.)) * hit * .035;`);
  };
}

export async function loadPlace(scene, renderer, buffer) {
  const place = await loadModel(buffer), sharp = Math.min(8, renderer.capabilities.getMaxAnisotropy()), seen = new Set();
  place.traverse(o => {
    if (!o.isMesh) return;
    o.matrixAutoUpdate = false; o.updateMatrix();
    const mat = o.material;
    if (seen.has(mat)) return; seen.add(mat);
    if (mat.map) mat.map.anisotropy = mat.name === 'leaves' ? 2 : sharp;
    if (mat.name === 'leaves') swaying(mat);
  });
  scene.add(place, sky());
  scene.fog = new THREE.Fog(HORIZON, 45, 135);
  scene.background = new THREE.Color(HORIZON);
  return place;
}

const SHELL = ['house', 'garage', 'patio_and_steps', 'outdoor_fireplace', 'garden_walls_and_fences', 'patio_and_yard_items', 'ground',
  'land_beyond_the_yard_1', 'land_beyond_the_yard_2', 'land_beyond_the_yard_3', 'land_beyond_the_yard_4'];      // the camera can swing out past the lot

// Hand the real shapes to the physics engine. Hedges and trunks become boxes as tall as their leaves.
export function addSolids(place, physics, terrain) {
  const part = n => place.getObjectByName(n);
  for (const n of SHELL) {
    const o = part(n); if (!o) continue;
    o.updateWorldMatrix(true, false);
    const p = o.geometry.attributes.position, pos = new Float32Array(p.count * 3), v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).toArray(pos, i * 3);
    physics.addMesh(pos, new Uint32Array(o.geometry.index.array));
  }
  // leaves to keep the camera out of
  const leafy = new LeafMap();
  for (const n of ['plants', 'trees_beyond_the_yard']) { const o = part(n); if (o) leafy.add(o.geometry.attributes.position.array, o.geometry.index.array); }
  leafy.grow(); physics.leaves = leafy;
  const { cell, cx, cz, map, ground } = terrain, x0 = cx(0) - cell / 2, z0 = cz(0) + cell / 2;
  const tops = new Map(), low = new Map();
  for (const n of ['plants', 'oak_trunk_pole_and_wires']) {
    const p = part(n)?.geometry.attributes.position; if (!p) continue;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), y = p.getY(i);
      if (map.block(x, z) !== 1) continue;
      const g = ground(x, z); if (y > g + 4.5 || y < g - .5) continue;
      const k = Math.floor((z0 - z) / cell) * 1000 + Math.floor((x - x0) / cell);
      tops.set(k, Math.max(tops.get(k) ?? -99, y)); low.set(k, Math.min(low.get(k) ?? 99, y - g));
    }
  }
  const solidHedge = terrain.boxes((c, r) => {
    const k = r * 1000 + c; return tops.has(k) && low.get(k) < .5 ? Math.round(tops.get(k) * 2) / 2 : null;
  });
  for (const b of solidHedge) physics.addHedge(b, b.key, -4);
}
