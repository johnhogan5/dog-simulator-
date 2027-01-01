// Runs the real movement code and physics over the real map, no browser needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { initPhysics, Physics, STEP } from '../src/physics.js';
import { makeTerrain, CURB_Z } from '../src/terrain.js';
import { Dog } from '../src/dog.js';
import { surfaceAt, layGround } from '../src/surfaces.js';
import { Gate } from '../gate.js';
import { findPath } from './path.mjs';
import { hidingPlaces, finds } from '../src/bones.js';

const json = JSON.parse(fs.readFileSync(new URL('../world.json', import.meta.url)));
const terrain = makeTerrain(json);
await initPhysics();
const physics = new Physics(terrain); layGround(json);
const S = terrain.spots;
const still = { x: 0, y: 0, sprint: false, jump: false, camYaw: 0 };
const at = (x, z, h = 0) => new Dog(terrain, physics, x, z, h);
const tick = (d, input, seconds, each) => {
  for (let i = 0; i < seconds / STEP; i++) { d.update({ ...still, ...input }, STEP); physics.step(); each?.(d); input = { ...input, jump: false }; }
};

// Steers along a path the way a thumb on the stick would.
function drive(from, to, sprint, limit = 90) {
  const path = findPath(terrain, from, to);
  const d = at(from[0], from[2]);
  let i = 0, time = 0, maxStep = 0, last = d.pos.y + d.stepOffset, rescued = 0;
  while (time < limit) {
    // nearest point a little further along, then aim ahead of it
    const far = k => Math.hypot(path[k][0] - d.pos.x, path[k][1] - d.pos.z);
    for (let k = i, n = Math.min(path.length, i + 15); k < n; k++) if (far(k) <= far(i)) i = k;
    const [tx, tz] = path[Math.min(path.length - 1, i + 5)], dx = tx - d.pos.x, dz = tz - d.pos.z;
    if (i >= path.length - 5 && Math.hypot(dx, dz) < 0.6) return { d, time, maxStep, rescued };
    d.update({ ...still, y: 1, sprint: sprint && i < path.length - 14, camYaw: Math.atan2(dx, dz) }, STEP); physics.step(); time += STEP;
    const y = d.pos.y + d.stepOffset; maxStep = Math.max(maxStep, Math.abs(y - last)); last = y;
    rescued += d.events.filter(e => e.type === 'rescued').length; d.events.length = 0;
  }
  assert.fail(`stuck at ${d.pos.x.toFixed(2)}, ${d.pos.z.toFixed(2)} heading for ${path[i]}`);
}

test('front lawn to back lawn and back again, trotting and sprinting', () => {
  for (const sprint of [false, true]) for (const [a, b] of [[S.front_lawn, S.back_lawn], [S.back_lawn, S.front_lawn]]) {
    const r = drive(a, b, sprint);
    assert.equal(r.rescued, 0);
    assert.ok(r.maxStep < 0.12, `height jumps ${r.maxStep}`);
    console.log(`  ${sprint ? 'sprint' : 'trot'} ${r.time.toFixed(1)} s, biggest height change in a frame ${(r.maxStep * 100).toFixed(1)} cm`);
  }
});

test('every named spot can be reached', () => { for (const k in S) if (k !== 'front_lawn') drive(S.front_lawn, S[k], false); });

test('every hidden bone can be reached on foot', () => {
  const list = hidingPlaces(terrain); assert.equal(list.length, Object.keys(S).length);
  for (const p of list) { const d = drive(S.front_lawn, [p.x, p.y, p.z], false).d; let got = finds(d, p); tick(d, { y: 1, camYaw: Math.atan2(p.x - d.pos.x, p.z - d.pos.z) }, .6, q => { got ||= finds(q, p); }); assert.ok(got, JSON.stringify(p)); }
  console.log('  ' + list.map(p => `${p.x.toFixed(1)} ${p.z.toFixed(1)}`).join(', '));
});

test('speeds build smoothly to about 2 and 7 m/s', () => {
  const d = at(2.5, 12); let last = 0;
  tick(d, { y: 1, camYaw: -Math.PI / 2 }, 1.5);
  assert.ok(Math.abs(d.speed - 2.1) < 0.15, d.speed);
  const e = at(9, 13);
  tick(e, { y: 1, sprint: true, camYaw: -Math.PI / 2 }, 2.4, x => { assert.ok(x.speed - last < 0.2); last = x.speed; });
  assert.ok(e.speed > 6.5 && e.speed < 7.1, e.speed);
  tick(e, {}, 0.1); assert.ok(e.speed > 5, 'does not stop dead');
  tick(e, {}, 2); assert.ok(e.speed < 0.05);
});

test('jumps higher than a step and lands', () => {
  const d = at(2.5, 8), y = d.pos.y; let top = 0;
  tick(d, { jump: true }, 1.2, x => { top = Math.max(top, x.pos.y - y); });
  assert.ok(top > 0.6 && top < 1, top);
  assert.ok(d.grounded && d.events.some(e => e.type === 'land'));
});

test('drops off the back wall but cannot walk up it', () => {
  const d = at(-1.5, -19.2);
  tick(d, { y: 1, camYaw: Math.PI }, 2.5);
  assert.ok(d.pos.y < -2.3 && d.pos.z < -20.2, JSON.stringify(d.pos));
  tick(d, { y: 1, camYaw: 0 }, 3);
  assert.ok(d.pos.y < -2.3, 'climbed the wall');
});

test('slides along the house instead of sticking', () => {
  const d = at(7.3, -2, Math.PI);
  tick(d, { y: 1, camYaw: Math.PI + 0.5 }, 4);
  assert.ok(d.pos.z < -4.5, JSON.stringify(d.pos));
});

test('running wild for ten minutes never leaves the map, enters a wall or gets stuck', () => {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const { minX, maxX, minZ } = terrain.bounds, seen = new Set();
  const d = at(S.front_lawn[0], S.front_lawn[2]);
  for (let i = 0; i < 900; i++) {
    tick(d, { y: 1, sprint: rnd() < 0.7, jump: rnd() < 0.4, camYaw: rnd() * 7 }, 0.67, x => {
      const { x: px, y, z } = x.pos;
      assert.ok(px > minX && px < maxX && z > minZ && z < CURB_Z && Number.isFinite(y));
      assert.notEqual(terrain.map.block(px, z), 1);
      assert.ok(y > terrain.ground(px, z) - 0.13, `under ground at ${px} ${y} ${z}`);
      seen.add(Math.round(px / 2) + ',' + Math.round(z / 2));
    });
    assert.equal(d.events.filter(e => e.type === 'rescued').length, 0, `rescued near ${JSON.stringify(d.pos)}`);
    d.events.length = 0;
  }
  console.log('  covered', seen.size, 'patches of 2 m');
});

test('surfaces match the photo', () => {
  const is = (k, s) => assert.equal(surfaceAt(S[k][0], S[k][2]), s, k);
  is('front_lawn', 'grass'); is('back_lawn', 'grass'); is('big_oak', 'grass');
  is('driveway', 'driveway'); is('garage_door', 'driveway');
  assert.equal(surfaceAt(5.4, 1.4), 'mulch'); assert.equal(surfaceAt(5.4, 3.1), 'stone'); assert.equal(surfaceAt(-3.4, -15.9), 'stone'); assert.equal(surfaceAt(-2.6, 8.2), 'stone');      // corner bed, front walk, step below the patio
  assert.equal(surfaceAt(4, -13), 'stone'); assert.equal(surfaceAt(0, -18.4), 'stone'); assert.equal(surfaceAt(0, -19.2), 'mulch');      // side door steps, a garden wall and the bed below it
  is('patio', 'stone'); is('sidewalk', 'stone'); is('front_door', 'stone');
});

// A stand-in for the model's gate, with the same hinge and width.
const fakePlace = () => { const [x, y, z] = json.gate.hinge; return { getObjectByName: () => ({ position: { x, y, z }, rotation: { y: 0 }, geometry: { computeBoundingBox() {}, boundingBox: { min: { z: -json.gate.width } } } }) }; };

test('driveway through the side gate to the patio and back, the gate opening away from her and shutting behind', () => {
  const drive0 = [7.5, 0, -15.8];
  for (const sprint of [false, true]) for (const [a, b, way] of [[drive0, S.patio, 1], [S.patio, drive0, -1]]) {
    const gate = new Gate(fakePlace()), path = findPath(terrain, a, b), said = []; assert.ok(path.some(p => Math.abs(p[0] - gate.middle.x) < .2 && Math.abs(p[1] - gate.middle.z) < .7), 'the way leads through the gate');
    const d = at(a[0], a[2]); let i = 0, widest = 0, crossing = null;
    for (let t = 0; t < 30 && i < path.length - 4; t += STEP) {
      const far = k => Math.hypot(path[k][0] - d.pos.x, path[k][1] - d.pos.z); for (let k = i, n = Math.min(path.length, i + 15); k < n; k++) if (far(k) <= far(i)) i = k;
      const [tx, tz] = path[Math.min(path.length - 1, i + 5)], was = d.pos.x; d.update({ ...still, y: 1, sprint, camYaw: Math.atan2(tx - d.pos.x, tz - d.pos.z) }, STEP); physics.step();
      const w = gate.update(STEP, d.pos); if (w) said.push(w); if (Math.abs(gate.open) > Math.abs(widest)) widest = gate.open; if ((was - gate.hinge.x) * (d.pos.x - gate.hinge.x) < 0) crossing = gate.open;
    }
    assert.ok(i >= path.length - 4, `stuck at ${d.pos.x}, ${d.pos.z}`); for (let t = 0; t < 4; t += STEP) { const w = gate.update(STEP, d.pos); if (w) said.push(w); }
    assert.deepEqual(said, ['open', 'shut']); assert.ok(gate.shut && gate.angle === 0); assert.equal(Math.sign(widest), way, 'swings away from her'); assert.ok(Math.abs(crossing) > .7, `only ${crossing} open as she goes through`);
    console.log(`  ${sprint ? 'sprint' : 'trot'}, ${way > 0 ? 'in ' : 'out'}: ${(Math.abs(crossing) * 100).toFixed(0)}% open as she goes through, swinging ${way > 0 ? 'into the yard' : 'toward the driveway'}`);
  }
});

test('paws by the side gate: grass between the stepping stones', () => {
  for (const [x, z] of json.gate.stepping_stones) assert.equal(surfaceAt(x, z), 'stone');
  assert.equal(surfaceAt(1, -15.3), 'grass'); assert.equal(surfaceAt(-.4, -15.6), 'grass'); assert.equal(surfaceAt(4, -15.8), 'driveway'); assert.equal(surfaceAt(0, -18), 'mulch');
});
