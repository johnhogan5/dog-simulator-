// Runs several minutes of game at full speed without drawing. Measures the camera and where thrown balls end up.
import { begin, page, check, errors, url, browser, server, shot } from './play.mjs';
await begin('?ratio=.4&every=100000&fur=0');
await page.evaluate(() => { game.sun.draw = () => {}; });      // nothing is drawn here, so skip the shadow pictures too
const r = await page.evaluate(() => {
  const g = game, keys = g.input.keys, out = { n: 0, tight: 0, hidden: 0, under: 0, jump: 0, min: 9, blocked: 0, where: {}, ms: 0 }; let last = null, seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const t0 = performance.now();
  const homes = Object.values(g.terrain.spots);
  for (let k = 0; k < 260; k++) {
    if (k % 20 === 0) { const h = homes[(k / 20) % homes.length]; Object.assign(g.dog.pos, { x: h[0], z: h[2], y: g.terrain.ground(h[0], h[2]) }); g.follow.snap(h[0], g.dog.pos.y, h[2], g.dog.heading); last = null; }
    keys.clear(); if (rnd() < .9) keys.add('KeyW'); if (rnd() < .3) keys.add('KeyA'); else if (rnd() < .4) keys.add('KeyD'); if (rnd() < .5) keys.add('ShiftLeft'); if (rnd() < .3) g.input.jump = true;
    for (let i = 0; i < 60; i++) {
      g.advance(1 / 60); const c = g.camera.position, d = g.dog.pos; out.n++;
      if (k % 20 === 0 && i < 30) { last = c.clone(); continue; }
      const room = g.follow.room; out.min = Math.min(out.min, room); if (room < 1) { out.tight++; const w = Math.round(d.x) + ',' + Math.round(d.z); out.where[w] = (out.where[w] || 0) + 1; } if (room <= .5) out.hidden++;
      if (c.y < g.terrain.ground(c.x, c.z) + .1) out.under++;
      if (last && last.distanceTo(c) > .55) out.jump++; last = c.clone();
    }
  }
  keys.clear(); out.ms = (performance.now() - t0) / out.n; return out;
});
const t = await page.evaluate(() => {
  const g = game, bad = [], far = []; let n = 0, hops = 0; g.input.keys.clear(); const hop = g.ball.hopOut.bind(g.ball); g.ball.hopOut = () => { hops++; hop(); };
  for (const [name, h] of Object.entries(g.terrain.spots)) for (let k = 0; k < 8; k++) {
    Object.assign(g.dog.pos, { x: h[0], z: h[2], y: g.terrain.ground(h[0], h[2]) }); g.dog.speed = g.dog.vx = g.dog.vz = 0; g.follow.yaw = k * Math.PI / 4;
    g.ball.kickOut(g.dog, g.follow.yaw); for (let i = 0; i < 600; i++) g.advance(1 / 60);
    n++; const b = g.ball.pos; far.push(Math.hypot(b.x - h[0], b.z - h[2]));
    // can a dog standing somewhere open get her nose to it?
    const ok = g.ball.canReach(b.x, b.y, b.z);
    if (!ok) bad.push(`${name}/${k} v${Math.hypot(g.ball.body.linvel().x, g.ball.body.linvel().z).toFixed(2)} at ${b.x.toFixed(1)},${b.y.toFixed(1)},${b.z.toFixed(1)}`);
  }
  far.sort((a, b) => a - b); return { n, hops, bad, middle: far[far.length >> 1] };
});
console.log(`${t.n} kicks, usual distance ${t.middle.toFixed(1)} m, hopped out of a hedge: ${t.hops}, out of reach: ${t.bad.length}`, t.bad.join('  ')); check(t.bad.length === 0, 'kicked balls can be reached');
const pc = v => (v / r.n * 100).toFixed(2) + '%';
console.log(`${(r.n / 3600).toFixed(1)} minutes. Under 1 m: ${pc(r.tight)}, dog hidden: ${pc(r.hidden)}, closest ${r.min.toFixed(2)} m, sudden jumps: ${pc(r.jump)}, game work per frame: ${r.ms.toFixed(2)} ms`);
console.log(Object.entries(r.where).sort((a, b) => b[1] - a[1]).slice(0, 8).map(q => q.join(' x')).join('  '));
check(r.under === 0, 'camera never under the ground'); check(r.hidden / r.n < .01, 'dog almost never hidden'); check(errors.length === 0, 'no errors ' + errors.join('; '));
await browser.close(); server.close(); process.exit();
