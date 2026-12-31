// A whole day on a phone-size screen: afternoon, sunset, night and morning, with a picture of each. The light must change, shadows must fall, and the lamps must come on.
import { begin, page, check, errors, browser, server, shot, lockstep, step } from './play.mjs';
await begin('?ratio=1&every=100000&fur=4'); await lockstep();
await page.evaluate(() => { const g = game, x = -2.6, z = 9, y = g.terrain.groundSmooth(x, z); Object.assign(g.dog.pos, { x, y, z }); g.dog.heading = .4; g.follow.snap(x, y, z, .4); });      // looking at the street, where the sun goes down
const see = async (name, time) => {
  await page.evaluate(t => { game.sun.time = t; game.sun.race = null; game.sun.fresh = true; }, time); await step(300);
  const r = await page.evaluate(() => {
    const g = game, r = g.renderer, gl = r.getContext(), W = r.domElement.width, H = r.domElement.height, px = new Uint8Array(W * H * 4);
    const draw = () => { r.render(g.scene, g.camera); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); }, mean = (x0, x1, y0, y1) => { const s = [0, 0, 0]; let n = 0; for (let y = Math.floor(y0 * H); y < y1 * H; y += 3) for (let x = Math.floor(x0 * W); x < x1 * W; x += 3, n++) for (let c = 0; c < 3; c++) s[c] += px[(y * W + x) * 4 + c]; return s.map(v => Math.round(v / n)); };
    draw(); const lawn = mean(.2, .8, 0, .3), sky = mean(.38, .6, .88, .99), all = px.slice();
    const S = g.sun.u.uSunCol.value, keep = S.clone(); const A = g.sun.u.uShadeA.value, B = g.sun.u.uShadeB.value; let lit = 0;
    g.sun.u.uRoOn.value = 0; const m = [g.sun.u.uMatA.value.clone(), g.sun.u.uMatB.value.clone()]; for (const k of ['uMatA', 'uMatB']) g.sun.u[k].value.makeTranslation(9, 9, 9); draw(); let n = 0; for (let i = 0; i < px.length; i += 28) { n++; if (px[i] + px[i + 1] + px[i + 2] > all[i] + all[i + 1] + all[i + 2] + 24) lit++; }
    g.sun.u.uMatA.value.copy(m[0]); g.sun.u.uMatB.value.copy(m[1]); draw(); return { lawn, sky, shade: lit / n, lamps: g.sun.u.uLampCol.value.filter(c => c.x > .1).length, night: g.sun.night, up: g.sun.up };
  });
  await shot('sky_' + name); console.log(name.padEnd(9), `sun ${r.up.toFixed(0)} degrees up, lawn ${r.lawn}, sky ${r.sky}, in shadow ${(r.shade * 100).toFixed(0)}% of the picture, lamps ${r.lamps}`); return r;
};
const sum = a => a[0] + a[1] + a[2], day = await see('afternoon', 250), set = await see('sunset', 381), night = await see('night', 436), dawn = await see('morning', 28);
check(sum(day.lawn) > sum(set.lawn) * 1.3 && sum(set.lawn) > sum(night.lawn), 'the lawn darkens from afternoon to sunset to night');
check(day.sky[2] > day.sky[0] + 20 && set.sky[0] > set.sky[2] - 10 && sum(night.sky) < 150, 'blue sky by day, warm at sunset, dark at night');
check(sum(night.lawn) > 24, 'still light enough to play at night'); check(Math.min(day.shade, set.shade, dawn.shade) > .01, 'the trees throw shadows on the open lawn');
check(day.lamps === 0 && night.lamps >= 3, 'lamps only at night'); check(night.night === 1 && day.night === 0 && dawn.night < .3, 'night comes and goes');
// how long is it dark, in seconds of play?
const dark = await page.evaluate(() => { const s = game.sun, t = s.time; let n = 0, all = 0; for (let k = 0; k < 485; k++) { s.time = k; s.palette(); all++; if (s.night > .5) n++; } s.time = t; s.palette(); return [n, all]; }); console.log(`  dark for ${dark[0]} s of a ${dark[1]} s day`); check(dark[0] > 60 && dark[0] < 110, 'a short night');
check(errors.length === 0, 'no errors ' + errors.join('; ')); await browser.close(); server.close(); process.exit();
