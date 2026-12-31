// A phone that cannot keep up: her fur goes down to 6, then half the grass goes, then the fine shadows, and only then sharpness. A steady 30 (battery saving) puts it all back.
import { begin, page, check, errors, browser, server, lockstep } from './play.mjs';
await begin('?every=100000'); await lockstep();
const look = () => page.evaluate(() => [game.fur, game.cover.amount, game.sun.u.uFine.value, game.ratio]);
const run = (ms, n) => page.evaluate(([ms, n]) => { for (let i = 0; i < n; i++) window.tick(ms); }, [ms, n]);
const seen = [await look()]; for (let k = 0; k < 10; k++) { await run(45, 90); const s = await look(); if (`${s}` !== `${seen.at(-1)}`) seen.push(s); }
console.log('fur, grass, shadows, sharpness:', seen.map(s => s.join(' ')).join(' > '));
const thin = seen.findIndex(s => s[1] === .5);
check(seen[0][1] === 1, 'starts with all the grass');
check(thin > 0 && seen[thin - 1][0] === 6 && seen[thin][2] === 1, 'grass is halved right after the fur reaches 6');
check(`${seen[thin + 1]}` === `6,0.5,0,${seen[0][3]}`, 'then simpler shadows, before sharpness');
check(seen.at(-1)[3] < seen[0][3], 'then sharpness');
await run(1000 / 30, 90 * 6); check(`${await look()}` === `10,1,1,${seen[0][3]}`, 'a steady 30 puts it all back');
check(errors.length === 0, 'no errors ' + errors.join('; '));
await browser.close(); server.close(); process.exit();
