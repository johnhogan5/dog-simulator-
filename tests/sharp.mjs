// The sharpness control: a slow spell costs a little and comes back, a phone held at 30 stays sharp.
import { begin, page, check, errors, browser, server, lockstep } from './play.mjs';
await begin('?every=100000', { deviceScaleFactor: 3 }); await lockstep();
const look = () => page.evaluate(() => [game.sharp.step, game.ratio, game.cover.amount]), run = (ms, n) => page.evaluate(([ms, n]) => { for (let i = 0; i < n; i++) window.tick(ms); }, [ms, n]);
const from = await look(); console.log('start', from); await run(1000 / 60, 900); const top = await look(); console.log('smooth', top); check(top[0] <= from[0], 'smooth running never costs sharpness');
await run(45, 260); const low = await look(); console.log('slow', low); check(low[0] > top[0], 'a slow spell makes it lighter');
await run(1000 / 60, 9000); const back = await look(); console.log('smooth again', back); check(back[0] <= top[0] + 1, 'and it comes back');
await page.evaluate(() => { game.sharp.show(); }); check(await page.evaluate(() => document.getElementById('speed').textContent.includes('frames a second')), 'the speed line shows'); check(errors.length === 0, 'no errors ' + errors.join('; '));
await browser.close(); server.close(); process.exit();
