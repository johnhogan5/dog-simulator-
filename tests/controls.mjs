// Buttons, two thumbs at once, looking around, jumping, tricks and the ball.
import { begin, page, shot, state, touch, lift, center, steer, check, errors, browser, server, pass } from './play.mjs';
await begin(); await page.evaluate(() => { game.sun.shadows = () => {}; });       // the shadows stand still here, tests/sky.mjs looks at those
const wait = pass, run = (f, a) => page.evaluate(f, a);
const put = (x, z, a) => run(([x, z, a]) => { Object.assign(game.dog.pos, { x, z, y: game.terrain.ground(x, z) }); game.dog.speed = game.dog.vx = game.dog.vz = 0; game.follow.yaw = game.dog.heading = a; }, [x, z, a]);
await run(() => { window.log = []; const b = game.ball, r = game.ro, s = game.sound; for (const [o, n, k] of [[b, 'lean', 'lean'], [b, 'knock', 'knock'], [b, 'kickOut', 'kick'], [r, 'nudge', 'nudge'], [r, 'bark', 'ro.bark'], [s, 'bark', 'sound.bark']]) { const f = o[n].bind(o); o[n] = (...a) => { log.push([k, game.sun.clock * 1000]); return f(...a); }; } });
const count = k => run(k => log.filter(e => e[0] === k).length, k);
check(await run(() => { let n = 0; game.scene.traverse(o => { if (o.isLight) n++; }); return n === 4; }), 'only her own two lights and the two lamps that follow her at night');
check(await run(() => game.sound.ctx.state === 'running' && game.sound.barks.length === 2), 'sound is on and both real barks are loaded');
// which way does she face? nose ahead of the origin along the way she runs
async function chase(ms, sprint) {
  const t = Date.now(), n = await count('knock'); while (Date.now() - t < ms) { const s = await state(); if (await count('knock') > n) break; if (sprint && Math.hypot(s.bx - s.x, s.bz - s.z) > 1) await touch(2, ...await center('#sprint')); else await lift(2); await steer(Math.atan2(s.bx - s.x, s.bz - s.z), s.yaw); }
  const s = await state(); await lift(1); await lift(2); return { ...s, hit: await count('knock') > n };
}
let s = await chase(12000); check(s.hit && await count('nudge') > 0, 'trotting at the ball pushes it with her nose'); await wait(1300);
let b = await state(); console.log('  it rolled', Math.hypot(b.bx - s.bx, b.bz - s.bz).toFixed(1), 'm'); check(Math.hypot(b.bx - s.bx, b.bz - s.bz) > 1, 'the ball rolls away');
await run(() => { game.ball.place({ x: -2, y: 1.2, z: 9 }); }); await put(4, 9, -Math.PI / 2); await wait(1200); s = await state(); check(s.word === 'Ball', 'button says Ball when it is far');
const n0 = await count('nudge'); s = await chase(9000, true); check(s.hit, `sprinting bumps it along (${s.speed.toFixed(1)} m/s)`);
await wait(1500); await page.tap('#ball'); await wait(350); await shot('ball_kicked'); check(await count('kick') === 1, 'Ball kicks it back out'); await wait(1800); s = await state(); console.log('  lands', Math.hypot(s.bx - s.x, s.bz - s.z).toFixed(1), 'm away');
await put(-4, 9, Math.PI / 2); await run(() => game.ball.place({ x: -3.1, y: game.terrain.ground(-3.1, 9) + .1, z: 9 })); await wait(500); s = await state(); check(s.word === 'Push', 'button says Push when it is right in front'); const k0 = await count('knock'); await page.tap('#ball'); await wait(130); await shot('push'); await wait(600); check(await count('knock') === k0 + 1, 'Push pushes it');
// facing: the nose must lead
await put(-8, 9, Math.PI / 2); await touch(1, 87, 260); await wait(900);
check(await run(() => { const g = game, h = g.ro.head.getWorldPosition(g.camera.position.clone()); return (h.x - g.ro.object.position.x) * g.dog.vx + (h.z - g.ro.object.position.z) * g.dog.vz > 0; }), 'she runs nose first');
await lift(1); await wait(900);
// two thumbs: hold sprint and stick, and jump
await put(-8, 9, Math.PI / 2); await touch(2, ...await center('#sprint')); await touch(1, 87, 300); await touch(1, 87, 260); await wait(1500); s = await state(); check(s.speed > 4.5, `stick and Sprint together: ${s.speed.toFixed(1)} m/s`);
await run(() => { window.top_ = 0; const y = game.dog.pos.y; const id = setInterval(() => { window.top_ = Math.max(window.top_, game.dog.pos.y - y); }, 10); setTimeout(() => clearInterval(id), 8000); });
await touch(3, ...await center('#jump')); await wait(120); await lift(3); await wait(200); await shot('jump'); await wait(1200); check(await run(() => window.top_ > .3), 'Jump works while both thumbs are down');
await lift(1); await lift(2); await wait(1500); s = await state(); check(s.speed < .3, 'lifting both thumbs stops her');
// tricks
await put(-4, 9, .6);
for (const [k, pose] of [['sit', 'sit'], ['lie', 'lie'], ['paw', 'sit']]) { await page.tap('#tricks'); await wait(300); if (k === 'sit') await shot('tricks_menu'); await page.tap('#' + k); await wait(1500); s = await state(); check(s.pose === pose, `${k} works`); await shot('trick_' + k); }
check(await run(() => !document.body.classList.contains('tricks')), 'the menu closes after a choice');
check(await run(() => { const f = game.ro.head.getWorldPosition(game.camera.position.clone()).sub(game.ro.object.position), c = game.camera.position.clone().sub(game.ro.object.position); return f.x * c.x + f.z * c.z > 0; }), 'the camera comes round to see her face');
await touch(1, 87, 262); await wait(700); s = await state(); check(!s.pose && s.speed > .5, 'moving cancels a trick'); await lift(1); await wait(700);
await page.tap('#tricks'); await wait(250); await page.tap('#spin'); await wait(500); check(await run(() => game.ro.busy), 'spin works'); await shot('trick_spin'); await wait(1300);
await page.tap('#tricks'); await wait(250); await page.tap('#sit'); await wait(900); await page.tap('#jump'); await wait(200); check(!(await state()).pose, 'jumping cancels a trick'); await wait(900);
await page.tap('#tricks'); await wait(250); await page.tap('#tricks'); await wait(250); check(await run(() => !document.body.classList.contains('tricks')), 'Tricks again closes the menu');
// looking, barking, sound
const y0 = (await state()).yaw; await touch(4, 560, 120); for (let i = 1; i <= 8; i++) await touch(4, 560 + i * 15, 120); await lift(4); await wait(200); check(Math.abs((await state()).yaw - y0) > .4, 'dragging on the right looks around');
let n = await count('sound.bark'); await page.tap('#bark'); await wait(700); check(await count('sound.bark') === n + 1 && await count('ro.bark') === n + 1, 'one tap, one bark, mouth and sound together');
await run(() => { const e = document.getElementById('bark'), f = t => e.dispatchEvent(new PointerEvent(t, { pointerId: 77, bubbles: true })); f('pointerdown'); f('pointerup'); setTimeout(() => { f('pointerdown'); f('pointerup'); }, 150); }); await wait(1000);
const gap = await run(() => { const t = log.filter(e => e[0] === 'sound.bark').slice(-2); return t[1][1] - t[0][1]; }); check(await count('sound.bark') === n + 3 && gap > 280 && gap < 520, `quick double tap barks twice, ${Math.round(gap)} ms apart`);
await page.tap('#mute'); await wait(200); check(await run(() => game.sound.muted), 'sound can be turned off');
// day and night
check(await run(() => game.sun.night === 0 && game.sun.hour > .6 && game.sun.hour < .8 && !document.body.classList.contains('night')), 'play starts in the afternoon, and the button shows a moon');
const dark = () => run(() => [game.sun.night, document.body.classList.contains('night'), !!game.sun.race, !!game.sound.night]); const race = () => page.waitForFunction(() => !game.sun.race, null, { timeout: 40000 });
await page.tap('#sky'); await wait(300); check((await dark())[2], 'the sky button sets the sky racing'); await race(); await wait(400); let d = await dark(); check(d[0] > .5 && d[1], `it ends at night (${d[0].toFixed(2)}), and the button shows a sun`); await shot('night');
await run(() => { game.sun.time = 420; }); await wait(500); check((await dark())[3], 'crickets at night');
await page.keyboard.press('KeyN'); await wait(200); await race(); await wait(400); d = await dark(); check(d[0] < .1 && !d[1] && !d[3], 'N goes on to morning, and the crickets stop'); await shot('morning');
// keyboard
await put(-8, 9, Math.PI / 2); await page.keyboard.down('KeyW'); await page.keyboard.down('ShiftLeft'); await wait(1500); s = await state(); check(s.speed > 2.5, `keyboard: ${s.speed.toFixed(1)} m/s`); await page.keyboard.up('KeyW'); await page.keyboard.up('ShiftLeft'); await wait(1200);
await page.keyboard.press('Digit2'); await wait(900); check((await state()).pose === 'lie', 'keyboard tricks');
check(errors.length === 0, 'no errors ' + errors.join('; ')); await browser.close(); server.close(); process.exit();
