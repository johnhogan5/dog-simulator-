// The Lab, built from simple shapes (balls and tapered tubes) that are melted together into one
// soft skin, then hung on a skeleton. Forward is +z, up is +y, paws at y = 0. Sizes in meters.
import * as THREE from '../vendor/three/three.module.js';
import { clamp } from './util.js';

const C = {
  gold: '#ecd3a0', back: '#dcb87c', cream: '#f6e8c8', pale: '#fdf5e2', ear: '#c9995c',
  nose: '#241b1a', mouth: '#6b2f31', tongue: '#e8808a', eye: '#2b1609', collar: '#d3202c', tag: '#f2c23e',
};

// The head is drawn at one size and then set on the neck: scaled up a touch and lowered.
const HS = 1.12, hx = x => x * HS, hy = y => .702 + (y - .735) * HS, hz = z => .378 + (z - .365) * HS;
const onHead = s => ({ ...s, c: [hx(s.c[0]), hy(s.c[1]), hz(s.c[2])], r: s.r.map(r => r * HS) });

// name: [parent, x, y, z] joint positions in the standing pose, in dog space
export const JOINTS = {
  body: [null, 0, .50, -.02],
  hips: ['body', 0, .51, -.10], chest: ['body', 0, .50, .06],
  neck: ['chest', 0, .55, .22], head: ['neck', 0, hy(.735), hz(.365)], jaw: ['head', 0, hy(.733), hz(.425)],
  tail0: ['hips', 0, .555, -.345], tail1: ['tail0', 0, .535, -.42], tail2: ['tail1', 0, .505, -.495],
  tail3: ['tail2', 0, .475, -.57], tail4: ['tail3', 0, .455, -.645],
};
for (const [s, k] of [[1, 'L'], [-1, 'R']]) {
  const f = s * .082, h = s * .084;
  Object.assign(JOINTS, {
    ['ear' + k]: ['head', hx(s * .066), hy(.834), hz(.396)], ['tip' + k]: ['ear' + k, hx(s * .093), hy(.778), hz(.406)],
    ['f' + k + '0']: ['chest', f, .475, .17], ['f' + k + '1']: ['f' + k + '0', f, .30, .095], ['f' + k + '2']: ['f' + k + '1', f, .095, .165],
    ['h' + k + '0']: ['hips', h, .465, -.25], ['h' + k + '1']: ['h' + k + '0', h, .305, -.165], ['h' + k + '2']: ['h' + k + '1', h, .15, -.325],
  });
}
export const PAW = { f: [.0, .19], h: [.0, -.29] };   // where the pads touch, y and z

// Shapes: ball(bone, color, center, radii) and tube(bone, color, from, to, r0, r1)
const ball = (bone, color, c, r) => ({ bone, color, c, r });
const tube = (bone, color, a, b, r0, r1) => ({ bone, color, a, b, r0, r1 });
const J = n => JOINTS[n].slice(1);

function bodyShapes() {
  const s = [
    ball('chest', C.gold, [0, .478, .165], [.122, .15, .16]),
    ball('chest', C.cream, [0, .43, .235], [.082, .10, .085]),
    ball('chest', C.back, [0, .565, .12], [.082, .055, .13]),
    ball('body', C.gold, [0, .488, .0], [.122, .132, .19]),
    ball('body', C.back, [0, .57, -.04], [.08, .045, .17]),
    ball('body', C.cream, [0, .415, .02], [.075, .06, .15]),
    ball('hips', C.gold, [0, .505, -.16], [.108, .108, .16]),
    ball('hips', C.gold, [0, .505, -.27], [.108, .11, .105]),
    ball('hips', C.back, [0, .575, -.22], [.075, .045, .12]),
    tube('neck', C.gold, [0, .535, .20], [0, .71, .372], .108, .084),
    tube('neck', C.cream, [0, .49, .255], [0, .66, .40], .066, .052),
  ];
  const tr = [.036, .037, .033, .028, .021, .010], end = [0, .445, -.715];
  for (let i = 0; i < 5; i++) s.push(tube('tail' + i, C.back, J('tail' + i), i < 4 ? J('tail' + (i + 1)) : end, tr[i], tr[i + 1]));
  for (const k of 'LR') {
    const x = J('f' + k + '0')[0], q = J('h' + k + '0')[0], f = n => J('f' + k + n), h = n => J('h' + k + n);
    s.push(
      ball('f' + k + '0', C.gold, [x * .95, .445, .155], [.05, .092, .07]),
      tube('f' + k + '0', C.gold, [x, .42, .14], f(1), .056, .043),
      tube('f' + k + '1', C.gold, f(1), f(2), .041, .031),
      tube('f' + k + '2', C.cream, f(2), [x, .04, .178], .031, .032),
      ball('f' + k + '2', C.pale, [x, .028, .196], [.041, .029, .052]),
      ball('h' + k + '0', C.gold, [q * .92, .425, -.235], [.06, .115, .088]),
      tube('h' + k + '0', C.gold, [q, .39, -.215], h(1), .066, .049),
      tube('h' + k + '1', C.gold, h(1), h(2), .046, .029),
      tube('h' + k + '2', C.cream, h(2), [q, .04, -.30], .028, .029),
      ball('h' + k + '2', C.pale, [q, .028, -.278], [.040, .028, .052]));
  }
  return s;
}

function headShapes() {
  const s = [
    ball('head', C.gold, [0, .745, .372], [.076, .075, .07]),
    ball('head', C.gold, [0, .795, .415], [.086, .074, .086]),
    ball('head', C.back, [0, .84, .40], [.055, .03, .055]),
    ball('head', C.gold, [0, .80, .468], [.062, .045, .045]),
    ball('head', C.cream, [0, .758, .54], [.046, .034, .082]),
    ball('head', C.pale, [0, .755, .594], [.043, .034, .036]),
  ];
  for (const x of [1, -1]) s.push(
    ball('head', C.gold, [x * .05, .768, .44], [.042, .046, .052]),
    ball('head', C.pale, [x * .024, .741, .572], [.027, .029, .053]));
  return s.map(onHead);
}
const jawShapes = () => [
  ball('jaw', C.cream, [0, .720, .505], [.036, .019, .09]),
  ball('jaw', C.pale, [0, .720, .570], [.029, .017, .032]),
].map(onHead);
const tongueShapes = () => [ball('jaw', C.tongue, [0, .739, .535], [.023, .007, .075])].map(onHead);
const earShapes = k => {
  const s = k === 'L' ? 1 : -1;
  return [
    ball('ear' + k, C.ear, [s * .077, .812, .400], [.021, .038, .041]),
    ball('tip' + k, C.ear, [s * .095, .764, .412], [.0145, .05, .049]),
    ball('tip' + k, C.ear, [s * .098, .724, .426], [.012, .034, .034]),
  ].map(onHead);
};

function distance(s, x, y, z) {
  if (s.c) {
    const [cx, cy, cz] = s.c, [a, b, c] = s.r, px = x - cx, py = y - cy, pz = z - cz;
    const k0 = Math.hypot(px / a, py / b, pz / c), k1 = Math.hypot(px / (a * a), py / (b * b), pz / (c * c));
    return k1 < 1e-9 ? -Math.min(a, b, c) : k0 * (k0 - 1) / k1;
  }
  const { a, b, r0, r1 } = s, bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
  const px = x - a[0], py = y - a[1], pz = z - a[2];
  const t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1);
  return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (r0 + (r1 - r0) * t);
}

// Melts shapes together (soft = how much) and adds the resulting skin to out.
function skin(out, shapes, size, soft, bones) {
  const lo = [9, 9, 9], hi = [-9, -9, -9];
  for (const s of shapes) for (let i = 0; i < 3; i++) {
    lo[i] = Math.min(lo[i], s.c ? s.c[i] - s.r[i] : Math.min(s.a[i], s.b[i]) - Math.max(s.r0, s.r1));
    hi[i] = Math.max(hi[i], s.c ? s.c[i] + s.r[i] : Math.max(s.a[i], s.b[i]) + Math.max(s.r0, s.r1));
  }
  const n = [0, 0, 0];
  for (let i = 0; i < 3; i++) { lo[i] -= size * 2; n[i] = Math.ceil((hi[i] - lo[i]) / size) + 3; }
  const field = (x, y, z) => {
    let d = 9;
    for (const s of shapes) {
      const e = distance(s, x, y, z), h = Math.max(soft - Math.abs(d - e), 0) / soft;
      d = Math.min(d, e) - h * h * soft * .25;
    }
    return d;
  };
  const [nx, ny, nz] = n, V = new Float32Array(nx * ny * nz), at = (i, j, k) => (k * ny + j) * nx + i;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++)
    V[at(i, j, k)] = field(lo[0] + i * size, lo[1] + j * size, lo[2] + k * size);

  const ids = new Int32Array(V.length).fill(-1), color = new THREE.Color(), mix = new THREE.Color();
  const e = .002;
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let x = 0, y = 0, z = 0, m = 0;
    const edge = (a, b, c, d, f, g) => {
      const p = V[at(i + a, j + b, k + c)], q = V[at(i + d, j + f, k + g)];
      if ((p < 0) === (q < 0)) return;
      const t = p / (p - q); x += a + (d - a) * t; y += b + (f - b) * t; z += c + (g - c) * t; m++;
    };
    for (const u of [0, 1]) for (const v of [0, 1]) { edge(0, u, v, 1, u, v); edge(u, 0, v, u, 1, v); edge(u, v, 0, u, v, 1); }
    if (!m) continue;
    x = lo[0] + (i + x / m) * size; y = lo[1] + (j + y / m) * size; z = lo[2] + (k + z / m) * size;
    let gx, gy, gz;
    for (let pass = 0; pass < 2; pass++) {      // pull the point onto the true surface
      const d = field(x, y, z);
      gx = field(x + e, y, z) - field(x - e, y, z); gy = field(x, y + e, z) - field(x, y - e, z); gz = field(x, y, z + e) - field(x, y, z - e);
      const l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l;
      const f = clamp(d, -size * .6, size * .6); x -= gx * f; y -= gy * f; z -= gz * f;
    }
    ids[at(i, j, k)] = out.pos.length / 3;
    out.pos.push(x, y, z); out.nor.push(gx, gy, gz);

    // nearest shapes decide the color and which bones move this bit of skin
    const ds = shapes.map(s => distance(s, x, y, z)), min = Math.min(...ds), w = {};
    let cw = 0; color.setRGB(0, 0, 0);
    shapes.forEach((s, q) => {
      const a = Math.exp(-(ds[q] - min) / .016), b = Math.exp(-(ds[q] - min) / .009);
      w[s.bone] = Math.max(w[s.bone] || 0, a); mix.set(s.color); cw += b;
      color.r += mix.r * b; color.g += mix.g * b; color.b += mix.b * b;
    });
    const grain = (1 + (Math.random() - .5) * .05) / cw;
    out.col.push(color.r * grain, color.g * grain, color.b * grain);
    const top = Object.entries(w).sort((a, b) => b[1] - a[1]).slice(0, 4); while (top.length < 4) top.push(['body', 0]);
    const sum = top.reduce((t, q) => t + q[1], 0);
    for (const [b, a] of top) { out.idx.push(bones.indexOf(b)); out.wgt.push(a / sum); }
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = V[at(i, j, k)] < 0;
    const face = (a, b, c, d, flip) => { flip ? out.tri.push(a, c, b, a, d, c) : out.tri.push(a, b, c, a, c, d); };
    if (s !== (V[at(i + 1, j, k)] < 0)) face(ids[at(i, j - 1, k - 1)], ids[at(i, j, k - 1)], ids[at(i, j, k)], ids[at(i, j - 1, k)], !s);
    if (s !== (V[at(i, j + 1, k)] < 0)) face(ids[at(i - 1, j, k - 1)], ids[at(i - 1, j, k)], ids[at(i, j, k)], ids[at(i, j, k - 1)], !s);
    if (s !== (V[at(i, j, k + 1)] < 0)) face(ids[at(i - 1, j - 1, k)], ids[at(i, j - 1, k)], ids[at(i, j, k)], ids[at(i - 1, j, k)], !s);
  }
}

// Adds a ready-made shape stuck to one bone.
function stick(out, geo, bone, color, bones) {
  const base = out.pos.length / 3, c = new THREE.Color(color), p = geo.attributes.position, n = geo.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    out.pos.push(p.getX(i), p.getY(i), p.getZ(i)); out.nor.push(n.getX(i), n.getY(i), n.getZ(i));
    out.col.push(c.r, c.g, c.b); out.idx.push(bones.indexOf(bone), 0, 0, 0); out.wgt.push(1, 0, 0, 0);
  }
  for (const i of geo.index.array) out.tri.push(base + i);
}

export function buildDog() {
  const names = Object.keys(JOINTS), bones = {}, root = new THREE.Group(), out = { pos: [], nor: [], col: [], idx: [], wgt: [], tri: [] };
  for (const n of names) {
    const [parent, x, y, z] = JOINTS[n], b = bones[n] = new THREE.Bone(), p = parent ? JOINTS[parent] : [0, 0, 0, 0];
    b.name = n; b.position.set(x - p[1], y - p[2], z - p[3]); b.userData.rest = b.position.clone();
    (parent ? bones[parent] : root).add(b);
  }
  skin(out, bodyShapes(), .0195, .05, names);
  skin(out, headShapes(), .0105, .022, names);
  skin(out, jawShapes(), .0105, .012, names);
  skin(out, tongueShapes(), .0065, .006, names);
  for (const k of 'LR') skin(out, earShapes(k), .0095, .022, names);

  for (const s of [1, -1]) {
    stick(out, new THREE.SphereGeometry(.0165, 14, 10).translate(hx(s * .042), hy(.806), hz(.493)), 'head', C.eye, names);
    stick(out, new THREE.SphereGeometry(.0046, 8, 6).translate(hx(s * .042) + .003, hy(.806) + .0075, hz(.493) + .0148), 'head', '#ffffff', names);
  }
  stick(out, new THREE.SphereGeometry(1, 14, 10).scale(.0265, .0195, .019).translate(0, hy(.780), hz(.626)), 'head', C.nose, names);
  const tilt = new THREE.Matrix4().makeRotationX(-.92);   // collar sits square on the neck
  stick(out, new THREE.TorusGeometry(.101, .0135, 8, 28).applyMatrix4(new THREE.Matrix4().makeScale(1, 1.04, 1.5))
    .applyMatrix4(tilt).translate(0, .625, .315), 'neck', C.collar, names);
  stick(out, new THREE.CylinderGeometry(.019, .019, .005, 14).rotateX(1.25).translate(0, .528, .390), 'neck', C.tag, names);

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(out.nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(out.col, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(out.idx, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(out.wgt, 4));
  g.setIndex(out.tri);

  const mesh = new THREE.SkinnedMesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.frustumCulled = false;
  root.add(mesh);
  root.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(names.map(n => bones[n])));

  const mouth = new THREE.Object3D(); mouth.position.set(0, -.022, .262); bones.head.add(mouth);
  return { root, bones, mesh, mouth };
}
