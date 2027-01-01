// The strips an iPhone really gives a page: inside Safari and Claude with every bar showing, and filling the screen.
// Checks that nothing on screen is cut off or overlaps anything else.
import { page, settle, shot, check, errors, url, browser, server } from './play.mjs';
const boxes = () => page.evaluate(() => {
  const out = [], names = ['score', 'mute', 'sky', 'full', 'stick', 'sprint', 'jump', 'bark', 'ball', 'dig', 'tricks', 'sit', 'lie', 'paw', 'spin', 'logo', 'start', 'tip'];
  for (const n of names) { const e = document.getElementById(n); if (!e.checkVisibility({ visibilityProperty: true })) continue; const inPlay = e.closest('#play'); if (inPlay && !document.body.classList.contains('playing')) continue; const r = e.getBoundingClientRect(); out.push({ n, l: r.left, t: r.top, r: r.right, b: r.bottom, round: getComputedStyle(e).borderRadius === '50%' }); }
  return out;
});
function judge(list, w, h, where) {
  const bad = [];
  for (const q of list) if (q.l < 0 || q.t < 0 || q.r > w + .5 || q.b > h + .5) bad.push(q.n + ' cut off');
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const a = list[i], b = list[j];
    const hit = a.round && b.round ? Math.hypot((a.l + a.r - b.l - b.r) / 2, (a.t + a.b - b.t - b.b) / 2) < (a.r - a.l + b.r - b.l) / 2 : a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1; if (hit) bad.push(a.n + ' over ' + b.n); }
  check(!bad.length, `${where} ${w} x ${h}: ${bad.join(', ') || list.length + ' things, all clear'}`);
}
await page.goto(url + '?ratio=1&fur=4&every=3'); await page.waitForFunction('window.game', null, { timeout: 40000 }); await page.tap('#tap'); await page.waitForTimeout(600);
check(await page.evaluate(() => !!document.fullscreenElement), 'fills the screen where the browser allows it'); await page.evaluate(() => document.exitFullscreen()); await page.waitForTimeout(400); await page.tap('#title'); await page.waitForFunction(() => game.title.phase === 'menu');
const sizes = [[731, 238], [731, 210], [667, 260], [844, 320], [844, 390], [932, 430], [390, 740]];
for (const full of [true, false]) for (const [w, h] of sizes) { await page.evaluate(f => { document.body.classList.toggle('canfull', f); document.body.classList.toggle('tip', !f); }, full); if (h > w) await page.evaluate(() => document.body.classList.add('upright')); await page.setViewportSize({ width: w, height: h }); await settle(); judge(await boxes(), w, h, 'menu'); if (!full && w === 731) { await page.waitForFunction(() => getComputedStyle(document.getElementById('start')).opacity === '1'); await shot(`menu_${h}`); } }
await page.setViewportSize({ width: 731, height: 238 }); await settle(); await page.tap('#start'); await page.waitForFunction(() => game.title.phase === 'play'); await page.waitForTimeout(1500);
check(await page.evaluate(() => game.sound.awake), 'the silent player that beats the ringer switch is running');
await shot('play_238'); await page.tap('#tricks'); await page.waitForTimeout(200); await settle(); await shot('tricks_238');
for (const full of [true, false]) for (const [w, h] of sizes) { await page.evaluate(f => { document.body.classList.toggle('canfull', f); document.body.classList.add('tricks'); }, full); await page.setViewportSize({ width: w, height: h }); await settle(); judge(await boxes(), w, h, 'play'); }
// with the Dig button out as well, tricks open and shut
await page.evaluate(() => { const g = game, [x, z] = [-8.6, -.6]; Object.assign(g.dog.pos, { x, z, y: g.terrain.ground(x, z) }); g.dog.speed = g.dog.vx = g.dog.vz = 0; }); await page.waitForFunction(() => document.body.classList.contains('bed'), null, { timeout: 15000 });
for (const open of [false, true]) for (const [w, h] of sizes) { await page.evaluate(o => { document.body.classList.add('canfull'); document.body.classList.toggle('tricks', o); }, open); await page.setViewportSize({ width: w, height: h }); await settle(); const list = await boxes(); judge(list, w, h, list.some(q => q.n === 'dig') ? 'dig' : 'dig tucked away'); }
// Her ball in every direction, near and far: the marker must stay on screen and clear of every button and its label.
for (const open of [false, true]) for (const [w, h] of sizes) {
  await page.evaluate(o => { document.body.classList.add('canfull'); document.body.classList.toggle('tricks', o); }, open); await page.setViewportSize({ width: w, height: h }); await settle();
  const bad = await page.evaluate(() => {
    const g = game, f = g.finder, V = f.v.constructor, p = g.ball.mesh.position.clone(), out = {}; let shown = 0; f.measure();
    const taken = [...document.querySelectorAll('#play button, #score, #stick, #mute, #sky, #full')].filter(e => e.checkVisibility({ visibilityProperty: true })).map(e => { const r = e.getBoundingClientRect(); return { n: e.id, l: r.left, t: r.top, r: r.right, b: r.bottom, c: Math.min(r.width, r.height) / 2 }; });
    for (let i = 0; i < 720; i++) for (const far of [1, 3, 7, 14, 25]) for (const y of [-1.5, 0, 1.5]) {
      const a = i * Math.PI / 360 * 2; p.set(g.dog.pos.x + Math.sin(a) * far, g.dog.pos.y + y, g.dog.pos.z + Math.cos(a) * far); f.update(p, far, g.camera, 1 / 60); if (!f.shown) continue; shown++;
      const m = f.box.style.transform.match(/-?[\d.]+/g).map(Number); if (!(m[0] > 24 && m[1] > 24 && m[0] < innerWidth - 24 && m[1] < innerHeight - 24)) out['off screen'] = 1;
      for (const b of taken) { const dx = Math.max(b.l + b.c - m[0], 0, m[0] - b.r + b.c), dy = Math.max(b.t + b.c - m[1], 0, m[1] - b.b + b.c); if (Math.hypot(dx, dy) < b.c + 22) out[b.n] = (out[b.n] || 0) + 1; }
    }
    return { out, shown, buttons: taken.length };
  });
  check(!Object.keys(bad.out).length && bad.shown > 1000, `ball marker ${w} x ${h}${open ? ', tricks open' : ''}: ${JSON.stringify(bad.out)} in ${bad.shown} places, ${bad.buttons} buttons`);
}
check(errors.length === 0, 'no errors ' + errors.join('; ')); await browser.close(); server.close(); process.exit();
