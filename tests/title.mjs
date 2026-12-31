// The title screen from the first tap to play, with pictures along the way, then skipping.
import { page, shot, check, errors, url, browser, server } from './play.mjs';
await page.goto(url + '?ratio=1'); await page.waitForFunction('window.game', null, { timeout: 40000 }); await shot('0_tap');
check(await page.evaluate(() => game.title.phase === 'off' && !game.sound.ctx), 'waits for a tap before any sound');
// Drive the clock by hand so slow drawing here cannot blur the timing.
await page.evaluate(() => { window.requestAnimationFrame = () => 0; }); await page.waitForTimeout(300); await page.tap('#tap');
check(await page.evaluate(() => game.sound.ctx?.state === 'running'), 'the tap turns sound on');
const to = t => page.evaluate(t => { const g = game; while (g.title.phase === 'intro' && g.title.t < t) g.advance(1 / 60); g.renderer.render(g.scene, g.camera); }, t);
for (const [t, n] of [[1.1, '1_letters'], [1.5, '2_word'], [2.0, '3_trot'], [2.4, '4_arrive'], [3.0, '5_sit'], [3.6, '6_tilt'], [3.85, '7_bark']]) { await to(t); await page.waitForTimeout(700); await shot(n); }
check(await page.evaluate(() => game.ro.pose === 'sit'), 'she sits'); await to(9); check(await page.evaluate(() => game.title.phase === 'menu' && !!game.sound.song), 'then the menu, with music');
await page.evaluate(() => { for (let i = 0; i < 60; i++) game.advance(1 / 60); game.renderer.render(game.scene, game.camera); }); await page.waitForTimeout(100);
for (let i = 0; i < 8 && await page.evaluate(() => getComputedStyle(document.getElementById('start')).opacity === '0'); i++) await page.waitForTimeout(90);
await shot('8_menu'); await page.locator('#start').dispatchEvent('click');
await page.evaluate(() => { for (let i = 0; i < 20; i++) game.advance(1 / 60); }); await page.waitForTimeout(450); await shot('9_lid_shut');
await page.evaluate(() => { for (let i = 0; i < 40; i++) game.advance(1 / 60); game.renderer.render(game.scene, game.camera); }); await page.waitForTimeout(600); await shot('10_play');
check(await page.evaluate(() => game.title.phase === 'play' && !game.sound.song), 'Press Start begins play and ends the tune');
check(errors.length === 0, 'no errors ' + errors.join('; ')); await browser.close(); server.close(); process.exit();
