// Front lawn to back lawn and back again, steering with a thumb on the stick. sprint: hold the Sprint button too.
import { page, shot, state, touch, lift, center, steer, check, errors, url, browser, server, findPath } from './play.mjs';
import { makeTerrain } from '../src/terrain.js';
import fs from 'node:fs';
const terrain = makeTerrain(JSON.parse(fs.readFileSync(new URL('../world.json', import.meta.url)))), S = terrain.spots;
const sprint = process.argv[4] === 'sprint', tag = sprint ? 'sprint' : 'trot';
await page.goto(url + '?ratio=.4&every=4'); await page.waitForFunction('window.game', null, { timeout: 40000 }); await page.tap('#start'); await page.waitForTimeout(1500);
const clear = () => page.evaluate(() => { const g = window.game, c = g.camera.position, h = g.terrain.ground(c.x, c.z); return { ok: c.y > h + .05, room: g.follow.room }; });
let worst = 9, under = 0, frames0 = await page.evaluate(() => game.renderer.info.render.frame), t0 = Date.now();
const pics = { trot: { back_stairs: [-5.9, -13.6], back_lawn: [-5, -23.5], stairs_up: [-5.7, -20.6], front_again: [-3, 4.5] }, sprint: { sprint_front: [-3.5, 5.6], patio: [-6.5, -8.3], sprint_back: [-4.6, -22.5] } }[tag];
async function go(from, to) {
  const path = findPath(terrain, from, to); let i = 0; const start = Date.now();
  while (Date.now() - start < 45000) {
    const s = await state(), far = k => Math.hypot(path[k][0] - s.x, path[k][1] - s.z);
    for (let k = i, n = Math.min(path.length, i + 70); k < n; k++) if (far(k) <= far(i) && Math.abs(terrain.ground(...path[k]) - s.y) < .6) i = k;   // a leap off the stairs may skip ahead
    const left = far(path.length - 1);
    if (left < .9 && i >= path.length - 8) { await lift(1); return true; }
    const [tx, tz] = path[Math.min(path.length - 1, i + 5)];
    const wantRun = sprint && i < path.length - 16 && left > 3;
    if (wantRun) await touch(2, ...await sprintAt); else if (sprint && running) await lift(2); running = wantRun;
    await steer(Math.atan2(tx - s.x, tz - s.z), s.yaw);
    const c = await clear(); if (!c.ok) under++; worst = Math.min(worst, c.room);
    for (const k in pics) if (Math.hypot(s.x - pics[k][0], s.z - pics[k][1]) < 1.1) { const p = pics[k]; delete pics[k]; await page.evaluate(() => new Promise(r => setTimeout(r, 0))); await shot(tag + '_' + k); }
  }
  console.log('stuck at', await state()); await lift(1); return false;
}
let running = false; const sprintAt = center('#sprint');
const a = await go(S.front_lawn, S.back_lawn); let s = await state(); check(a && s.y < -2.3, `${tag}: front lawn to back lawn by touch`);
const b = await go([s.x, s.y, s.z], S.front_lawn); s = await state(); check(b && s.z > 4, `${tag}: back lawn to front lawn by touch`);
check(under === 0, 'camera never under the ground'); console.log('closest camera', worst.toFixed(2), 'm');
console.log('frames/s here (software drawing, not a phone):', ((await page.evaluate(() => game.renderer.info.render.frame) - frames0) / ((Date.now() - t0) / 1000)).toFixed(1));
check(errors.length === 0, 'no errors ' + errors.join('; ')); await browser.close(); server.close(); process.exit();
