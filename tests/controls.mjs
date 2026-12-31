// Buttons, two thumbs at once, looking around, jumping and the ball.
import { page, shot, state, touch, lift, center, steer, check, errors, url, browser, server } from './play.mjs';
await page.goto(url + '?ratio=.4&every=4'); await page.waitForFunction('window.game', null, { timeout: 40000 }); await page.tap('#start'); await page.waitForTimeout(1500);
const wait = ms => page.waitForTimeout(ms), run = f => page.evaluate(f);
check(await run(() => game.sound.ctx.state === 'running'), 'Start turns sound on');
// run to the ball without any button: stick only
async function chase(ms, sprint) {
  const t = Date.now(); while (Date.now() - t < ms) { const s = await state(); if (s.held) break; if (sprint && Math.hypot(s.bx - s.x, s.bz - s.z) > 4) await touch(2, ...await center('#sprint')); else await lift(2); await steer(Math.atan2(s.bx - s.x, s.bz - s.z), s.yaw); }
  await lift(1); await lift(2); return state();
}
let s = await chase(12000); check(s.held, 'running over the ball grabs it'); check(s.word === 'Drop' || (await wait(200), (await state()).word === 'Drop'), 'button says Drop');
await wait(700); await shot('ball_in_mouth');
await page.tap('#ball'); await wait(900); s = await state(); check(!s.held, 'Drop lets go'); console.log('  ball', Math.hypot(s.bx - s.x, s.bz - s.z).toFixed(2), 'm away, button', s.word);
if (s.word === 'Grab') { await page.tap('#ball'); await wait(300); check((await state()).held, 'Grab picks it up'); await page.tap('#ball'); await wait(300); }
// step back from it, then have one thrown
await run(() => { game.ball.body.setTranslation({ x: 3, y: 1, z: 14 }, true); }); await wait(300);
check((await state()).word === 'Throw', 'button says Throw when the ball is far'); await page.tap('#ball'); await wait(450); await shot('ball_thrown');
s = await chase(20000, true); console.log('  ', JSON.stringify(s)); check(s.held, 'chased a throw at a sprint and grabbed it');
await run(() => { Object.assign(game.dog.pos, { x: -8, z: 9, y: game.terrain.ground(-8, 9) }); game.follow.yaw = Math.PI / 2; game.dog.heading = Math.PI / 2; }); await wait(200);
// two thumbs: hold sprint and stick, slide the sprint thumb to look, and jump
await touch(2, ...await center('#sprint')); await touch(1, 87, 300); await touch(1, 87, 260); await wait(1800); s = await state(); check(s.speed > 4.5, `stick and Sprint together: ${s.speed.toFixed(1)} m/s`);
await page.evaluate(() => { window.top_ = 0; const y = game.dog.pos.y; const id = setInterval(() => { window.top_ = Math.max(window.top_, game.dog.pos.y - y); }, 10); setTimeout(() => clearInterval(id), 2500); });
await touch(3, ...await center('#jump')); await wait(120); await lift(3); await wait(200); await shot('jump'); await wait(1300);
console.log('  highest', (await run(() => window.top_)).toFixed(2)); check(await run(() => window.top_ > .3), 'Jump works while both thumbs are down');
await lift(1); await lift(2); await wait(1500); s = await state(); check(s.speed < .3, 'lifting both thumbs stops the dog');
const y0 = (await state()).yaw; await touch(4, 560, 120); for (let i = 1; i <= 8; i++) await touch(4, 560 + i * 15, 120); await lift(4); await wait(200); const y1 = (await state()).yaw; check(Math.abs(y1 - y0) > .4, 'dragging on the right looks around');
await page.tap('#bark'); await wait(130); check(await run(() => game.anim.barkT < 3), 'Bark works');
await page.tap('#mute'); await wait(200); check(await run(() => game.sound.muted), 'sound can be turned off');
// keyboard
await run(() => { Object.assign(game.dog.pos, { x: -8, z: 9, y: game.terrain.ground(-8, 9) }); game.follow.yaw = Math.PI / 2; game.dog.heading = Math.PI / 2; });
await page.keyboard.down('KeyW'); await page.keyboard.down('ShiftLeft'); await wait(1500); s = await state(); check(s.speed > 2.5, `keyboard: ${s.speed.toFixed(1)} m/s`); await page.keyboard.up('KeyW'); await page.keyboard.up('ShiftLeft');
check(errors.length === 0, 'no errors ' + errors.join('; ')); await browser.close(); server.close(); process.exit();
