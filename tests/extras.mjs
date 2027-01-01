// The extras, on a phone-size screen with real touches: the hidden bones and their counter, the zoomies meter, digging in the garden beds, and the speed line.
import { begin, page, check, errors, browser, server, shot, pass, touch, lift, center } from './play.mjs';
await begin('?ratio=1&every=6&fur=0'); const run = (f, a) => page.evaluate(f, a); await run(() => { game.sun.shadows = () => {}; });
const put = (x, z, a) => run(([x, z, a]) => { Object.assign(game.dog.pos, { x, z, y: game.terrain.ground(x, z) }); game.dog.speed = game.dog.vx = game.dog.vz = 0; game.dog.stepOffset = 0; game.dog.heading = a; game.follow.snap(x, game.dog.pos.y, z, a); }, [x, z, a]);
const text = s => page.locator(s).textContent();

// ---------- bones
const places = await run(() => game.bones.places.map(p => ({ ...p }))); check(await text('#bonecount') === `0/${places.length}` && places.length === 12, 'the counter starts at 0/12');
await run(() => { window.rung = []; const b = game.sound.bone.bind(game.sound); game.sound.bone = (...a) => { rung.push(a); b(...a); }; });
const [p] = places; const from = await run(p => { const s = game.terrain; for (let i = 0; i < 32; i++) { const a = i * .196, x = p.x + Math.sin(a) * 1.7, z = p.z + Math.cos(a) * 1.7; let ok = true; for (let k = 0; k <= 1; k += .1) for (let j = 0; j < 8; j++) if (s.isSolid(p.x + (x - p.x) * k + Math.cos(j) * .3, p.z + (z - p.z) * k + Math.sin(j) * .3)) ok = false; if (ok && Math.abs(s.ground(x, z) - p.y) < .2) return [x, z, a + Math.PI]; } }, p);
await put(...from); await run(() => { game.leaves; }); await pass(500); await run(() => new Promise(r => { const g = game; g.renderer.setPixelRatio(1); g.renderer.render(g.scene, g.camera); r(); })); await shot('bone_ahead');
await touch(1, 87, 262); await page.waitForFunction(() => game.bones.found === 1, null, { timeout: 30000 }).catch(() => {}); await lift(1);
check(await text('#bonecount') === '1/12' && await run(() => rung.length === 1), 'running over one finds it, with a sound'); await pass(900);
check(await run(() => !game.bones.bones[0].o.visible && game.bones.found === 1), 'and it is gone, counted once');
for (const q of places.slice(1)) { await put(q.x, q.z, 0); await pass(120); }
check(await text('#bonecount') === '12/12' && await run(() => rung.length === 12 && rung[11][1] === true && getComputedStyle(document.getElementById('cheer')).visibility === 'visible'), 'all twelve can be found, and the last one gets a cheer'); await shot('bones_all'); await pass(2000);
check(await run(() => getComputedStyle(document.getElementById('cheer')).visibility === 'hidden'), 'the cheer goes away');

// ---------- zoomies: run laps of the front lawn with the real buttons
const bar = () => run(() => new DOMMatrix(getComputedStyle(document.querySelector('#zoom i')).transform).a); await put(-8, 10, Math.PI / 2); check(await bar() === 0, 'the zoomies meter starts empty');
await run(() => { window.barks = 0; const b = game.sound.bark.bind(game.sound); game.sound.bark = () => { barks++; b(); }; window.peak = 0; });
await touch(2, ...await center('#sprint')); await touch(1, 87, 262); const turn = async () => { const s = await run(() => ({ x: game.dog.pos.x, z: game.dog.pos.z, h: game.follow.yaw })), a = Math.atan2(s.x + 2, s.z - 9.5) + Math.PI / 2 + Math.max(-.7, Math.min(.7, (Math.hypot(s.x + 2, s.z - 9.5) - 4) * .5)), q = s.h - a; await touch(1, 87 + Math.sin(q) * 42, 305 - Math.cos(q) * 42); };
let half = 0; for (let i = 0; i < 400 && !(await run(() => game.wild)); i++) { await turn(); if (!half && await bar() > .45) { half = 1; await shot('zoom_half'); } }
check(half && await run(() => game.wild > 0 && document.body.classList.contains('zooming') && barks === 1), 'sprinting fills it, and full means zoomies, with a bark'); await pass(350); await shot('zoomies');
await lift(1); await lift(2); await pass(5200); check(await run(() => game.wild === 0 && !document.body.classList.contains('zooming')) && await bar() < .05, 'they run out after five seconds, and the meter is empty again');

// ---------- digging
const seen = () => page.locator('#dig').evaluate(e => e.checkVisibility({ visibilityProperty: true })); await put(-8, 10, 0); await pass(500); check(!await seen(), 'no Dig button on the lawn');
await put(-8.6, -.6, 1.2); await run(() => { window.raked = 0; const d = game.sound.dig.bind(game.sound); game.sound.dig = () => { raked++; d(); }; }); await pass(600); check(await seen(), 'it shows up in a garden bed');
await touch(3, ...await center('#dig')); await pass(1100); check(await run(() => raked > 4 && game.ro.actions.dig.getEffectiveWeight() > .8), 'holding it digs, with sound'); await run(() => game.follow.showOff(game.dog.heading)); await pass(900); await shot('dig');
await lift(3); await pass(900); const n = await run(() => raked); await pass(500); check(await run(n => raked === n && game.ro.actions.dig.getEffectiveWeight() < .05, n), 'letting go stops');
await touch(3, ...await center('#dig')); await pass(500); await touch(1, 87, 262); await pass(700); check(await run(() => game.ro.actions.dig.getEffectiveWeight() < .1 && game.dog.speed > .5), 'moving stops it too'); await lift(1); await lift(3);
await put(-8.6, -.6, 1.2); await pass(500); await page.keyboard.down('KeyF'); await pass(900); check(await run(n => raked > n + 2, n), 'F digs on a keyboard'); await page.keyboard.up('KeyF');

// ---------- three quick taps on the bone counter: the speed line. As a player has it, with the sharpness free to move
await begin('?every=100000&fur=0');
const line = () => run(() => document.getElementById('speed')?.textContent ?? null), tap = n => run(async n => { const e = document.getElementById('bones'); for (let i = 0; i < n; i++) { e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 50 })); e.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 50 })); await new Promise(r => setTimeout(r, 120)); } }, n);
await page.touchscreen.tap(...await center('#bones')); check(await run(() => document.elementFromPoint(66, 28).closest('#score') !== null), 'the counter can be tapped'); await page.waitForTimeout(1100);
await tap(2); await page.waitForTimeout(1100); check(await line() === null, 'two taps do nothing'); await tap(3); check(/^\d+ frames a second, sharpness [\d.]+ of [\d.]+$/.test(await line()), `three show the speed line: ${await line()}`); await shot('speed_line'); await page.waitForTimeout(1000); await tap(3); check(await line() === null, 'three more hide it');

check(errors.length === 0, 'no errors ' + errors.join('; ')); await browser.close(); server.close(); process.exit();
