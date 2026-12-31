// Runs the game wild, and scores each settled view with the real triangles: how much leaf, wall and ground is close to the eye or in front of Ro.
import { begin, page, check, errors, browser, server } from './play.mjs';
await begin('?ratio=1&every=100000&fur=0');
await page.evaluate(() => { game.sun.draw = () => {}; });      // nothing is drawn here, so skip the shadow pictures too
const r = await page.evaluate(async () => {
  const THREE = await import('/vendor/three/three.module.js'), g = game, T = g.terrain, place = g.scene.children.find(o => o.getObjectByName?.('plants'));
  // leaf points on a fine grid, from the triangles themselves
  const cell = .1, leaf = new Set(), key = (x, y, z) => Math.floor(x / cell) + ',' + Math.floor(y / cell) + ',' + Math.floor(z / cell);
  for (const n of ['plants', 'trees_beyond_the_yard']) { const o = place.getObjectByName(n), p = o.geometry.attributes.position, ix = o.geometry.index.array, a = new THREE.Vector3(), b = a.clone(), c = a.clone(), q = a.clone();
    for (let i = 0; i < ix.length; i += 3) { a.fromBufferAttribute(p, ix[i]); if (Math.abs(a.x) > 17 || a.z > 23 || a.z < -34 || a.y > 5) continue; b.fromBufferAttribute(p, ix[i + 1]); c.fromBufferAttribute(p, ix[i + 2]);
      const m = Math.max(1, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), a.distanceTo(c)) / .08)); for (let u = 0; u <= m; u++) for (let v = 0; v <= m - u; v++) { q.copy(a).multiplyScalar(1 - (u + v) / m).addScaledVector(b, u / m).addScaledVector(c, v / m); leaf.add(key(q.x, q.y, q.z)); } } }
  const inLeaf = (x, y, z) => leaf.has(key(x, y, z));
  const down = new THREE.Raycaster(), grounds = ['ground_grass', 'ground_mulch', 'ground_driveway', 'ground_sidewalk', 'ground_walk', 'beyond_grass', 'beyond_street', 'beyond_sidewalk', 'ground_side'].map(n => place.getObjectByName(n)); grounds.forEach(o => { o.updateMatrixWorld(true); });
  const out = { n: 0, eyeInLeaf: 0, nearLeaf: 0, blocked: 0, low: 0, low2: 0, minUp: 9, tight: 0, hidden: 0, worst: [] }; let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const homes = Object.values(T.spots).concat([[-11, 0, -2], [11, 0, 0], [0, 0, 3.2], [-2, 0, -17.5], [8, 0, -10], [-9, 0, 4], [1, 0, -16], [-11, 0, -18]]);
  const keys = g.input.keys;
  for (let k = 0; k < 420; k++) {
    if (k % 10 === 0) { const h = homes[(k / 10) % homes.length]; Object.assign(g.dog.pos, { x: h[0], z: h[2], y: T.ground(h[0], h[2]) }); g.follow.snap(h[0], g.dog.pos.y, h[2], g.dog.heading); }
    keys.clear(); if (rnd() < .85) keys.add('KeyW'); if (rnd() < .3) keys.add('KeyA'); else if (rnd() < .4) keys.add('KeyD'); if (rnd() < .3) keys.add('ShiftLeft'); if (rnd() < .2) g.input.jump = true;
    if (rnd() < .25) g.follow.look(rnd() * 3 - 1.5, rnd() * .9 - .5);
    for (let i = 0; i < 60; i++) {
      g.advance(1 / 60); if (i % 6 || (k % 10 === 0 && i < 40)) continue; out.n++;
      const c = g.camera.position, d = g.ro.object.position, room = g.follow.room; if (room < 1) out.tight++; if (room <= .5) { out.hidden++; continue; }
      let near = 0, eye = 0; for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) for (let e = -3; e <= 3; e++) { const R = Math.hypot(a, b, e) * .1; if (R <= .3 && inLeaf(c.x + a * .1, c.y + b * .1, c.z + e * .1)) { near = 1; if (R <= .15) eye = 1; } }
      out.nearLeaf += near; out.eyeInLeaf += eye;
      const to = new THREE.Vector3(d.x - c.x, d.y + .4 - c.y, d.z - c.z), L = to.length(); let hit = 0; for (let s = .15; s < L - .45; s += .08) if (inLeaf(c.x + to.x * s / L, c.y + to.y * s / L, c.z + to.z * s / L)) hit++; if (hit) out.blocked++;
      down.set(new THREE.Vector3(c.x, c.y + 1.2, c.z), new THREE.Vector3(0, -1, 0)); down.far = 6; const q = down.intersectObjects(grounds, false)[0]; if (q) { const up = c.y - q.point.y; out.minUp = Math.min(out.minUp, up); if (up < .1) { out.low++; out.worst.push([d.x, d.y, d.z, c.x, c.y, c.z, up].map(v => +v.toFixed(2))); } if (up < .25) out.low2++; }
    }
  }
  keys.clear(); out.worst.sort((a, b) => a[6] - b[6]); out.worst = out.worst.slice(0, 6); return out;
});
const pc = v => (v / r.n * 100).toFixed(2) + '%';
console.log({ views: r.n, 'eye inside leaves': pc(r.eyeInLeaf), 'leaves within 30 cm of the eye': pc(r.nearLeaf), 'leaves between eye and Ro': pc(r.blocked), 'eye under or within 10 cm of ground': pc(r.low), 'within 25 cm of ground': pc(r.low2), 'lowest over ground': r.minUp.toFixed(2), 'under 1 m': pc(r.tight), hidden: pc(r.hidden) }); check(r.eyeInLeaf / r.n < .02, 'the camera is hardly ever among leaves, and those that are close fade'); check(r.minUp > .17 && r.low2 / r.n < .005, 'the camera stays off the ground'); check(r.hidden / r.n < .025, 'Ro is almost never hidden'); check(errors.length === 0, 'no errors ' + errors.join('; '));
await browser.close(); server.close(); process.exit();
