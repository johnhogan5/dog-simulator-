// Runs the real movement code and physics over the real map, no browser needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { initPhysics, Physics, STEP } from '../src/physics.js';
import { makeTerrain, CURB_Z } from '../src/terrain.js';
import { Dog } from '../src/dog.js';
import { surfaceAt } from '../src/surfaces.js';
import { findPath } from './path.mjs';

const json = JSON.parse(fs.readFileSync(new URL('../world.json', import.meta.url)));
const terrain = makeTerrain(json);
await initPhysics();
const physics = new Physics(terrain);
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
  is('patio', 'stone'); is('sidewalk', 'stone'); is('front_door', 'stone');
});
