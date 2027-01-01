// Plays the game in a real browser at iPhone size with real touches, and takes pictures.
// Usage: node tests/play.mjs <output folder> [scale]
import { createRequire } from 'node:module';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { findPath } from './path.mjs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = createRequire('/opt/node-tools/node_modules/')('playwright'); }
const root = process.env.GAME ? path.resolve(process.env.GAME) : new URL('..', import.meta.url).pathname,   // GAME: test a packed copy instead
  out = process.argv[2] || '/tmp/dog', scale = +(process.argv[3] || 2);
fs.mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = http.createServer((q, r) => {
  const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); try { const b = fs.readFileSync(f.endsWith('/') ? f + 'index.html' : f);
    r.setHeader('content-type', types[path.extname(f.endsWith('/') ? 'x.html' : f)] || 'application/octet-stream'); r.setHeader('content-length', b.length); r.end(b); } catch { r.statusCode = 404; r.end(); }
}).listen(0);
const url = `http://localhost:${server.address().port}/`;
const browser = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: scale, isMobile: true, hasTouch: true });
const page = await ctx.newPage(); const errors = [];
page.on('pageerror', e => errors.push(e.message)); page.on('console', m => m.type() === 'error' && errors.push(m.text())); page.on('requestfailed', r => errors.push('failed ' + r.url()));
page.on('request', r => { if (!r.url().startsWith(url) && !/^(data|blob):/.test(r.url())) errors.push('outside request ' + r.url()); });
if (!process.argv[1].endsWith('strip.mjs')) await page.addInitScript(() => { Element.prototype.requestFullscreen = async () => {}; });      // keep the window the size we set
await page.addInitScript(() => addEventListener('pointerdown', e => { window.lastDown = e.pointerId; }, true));
export const cdp = await ctx.newCDPSession(page);
const shot = n => page.screenshot({ path: `${out}/${n}.png` });
const state = () => page.evaluate(() => { const g = window.game, p = g.dog.pos; return { x: p.x, y: p.y, z: p.z, speed: g.dog.speed, yaw: g.follow.yaw, grounded: g.dog.grounded, near: g.ball.noseGap(g.dog), pose: g.ro.pose, bx: g.ball.pos.x, by: g.ball.pos.y, bz: g.ball.pos.z, surface: g.dog.surface, word: document.getElementById('ballword').textContent, t: performance.now() }; });

// fingers
const fingers = new Map();
let presses = 0;
async function touch(id, x, y) {
  const f = fingers.get(id), type = f ? 'touchMove' : 'touchStart'; if (f) Object.assign(f, { x, y }); else fingers.set(id, { id: ++presses, x, y });
  await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...fingers.values()].map(({ id, x, y }) => ({ id, x, y })) });
  if (!f) fingers.get(id).pointer = await page.evaluate(() => window.lastDown);
}
// The browser tool says nothing to the page when one finger of two lifts, so tell it the way a phone does.
async function lift(id) {
  const f = fingers.get(id); if (!f) return; fingers.delete(id);
  if (!fingers.size) return cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.evaluate(p => window.dispatchEvent(new PointerEvent('pointerup', { pointerId: p, pointerType: 'touch', bubbles: true })), f.pointer);
}
const center = async s => { const b = await page.locator(s).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
const STICK = [87, 305], THROW = 42;
const steer = (ang, yaw, k = 1) => { const a = yaw - ang; return touch(1, STICK[0] + Math.sin(a) * THROW * k, STICK[1] - Math.cos(a) * THROW * k); };
// fur=n in the query thins her fur, for machines without a graphics chip. The game itself knows nothing about it.
async function open(query) { await page.goto(url + query); await page.waitForFunction('window.game', null, { timeout: 40000 }); const fur = new URLSearchParams(query).get('fur'); if (fur) await page.evaluate(n => game.ro.setFur(n), +fur); }
// Through the title screen the way a player goes. skip: tap past the intro.
async function begin(query = '?ratio=.4&every=8&fur=0', skip = true) {
  await open(query); await page.tap('#tap');
  await page.waitForTimeout(450); if (skip) await page.tap('#title');
  await page.waitForFunction(() => game.title.phase === 'menu' && game.title.t > .5, null, { timeout: 30000 });       // the menu ignores taps at first, in game time
  await page.tap('#start'); await page.waitForFunction(() => game.title.phase === 'play', null, { timeout: 15000 }); await page.waitForTimeout(900);
}
// Lockstep: the game stops, and moves on only when the test says so. How fast this machine draws then changes nothing.
const lockstep = () => page.evaluate(() => new Promise(done => {
  const real = requestAnimationFrame; let now = performance.now(), next = null;
  window.requestAnimationFrame = f => { next = f; done(); return 1; }; performance.now = () => now;
  window.tick = ms => { now += ms; const f = next; next = null; f(now); };       // one picture, that long after the last
  window.step = ms => { for (let left = ms; left > .1; left -= 1000 / 60) tick(1000 / 60); }; real(() => {});
}));
const step = ms => page.evaluate(m => window.step(m), ms);
// Waits in game time, so a machine that draws slowly gets the same game.
const pass = async ms => { const until = await page.evaluate(m => game.sun.clock + m / 1000, ms); await page.waitForFunction(t => game.sun.clock >= t, until, { timeout: 60000 }); };
// Until buttons and letters have finished sliding into place.
const settle = async () => { await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); await page.waitForFunction(() => !document.getAnimations().some(a => a instanceof CSSTransition && a.playState !== 'finished')); };
const check = (ok, what) => { console.log(ok ? 'PASS' : 'FAIL', what); if (!ok) process.exitCode = 1; };

export { lockstep, step, pass, settle, open, begin, page, shot, state, touch, lift, center, steer, check, errors, url, out, browser, server, findPath, STICK };
