// Renders each sound offline and measures it: loud enough, no clipping, and different on each surface.
import { page, check, errors, url, browser, server } from './play.mjs';
await page.goto(url + 'style.css');
const r = await page.evaluate(async () => {
  const { Sound } = await import('/src/audio.js'), out = {}, wavs = await Promise.all(['/bark1.wav', '/bark2.wav'].map(f => fetch(f).then(r => r.arrayBuffer())));
  const plays = { grass: s => s.paw('grass', 6, true), stone: s => s.paw('stone', 6, true), driveway: s => s.paw('driveway', 6, true), mulch: s => s.paw('mulch', 6, true), bark: s => s.bark(), land: s => s.land('grass', 5), bird: s => s.bird(), knock: s => s.knock(6), kick: s => s.kick(), letterR: s => s.chime(0), letterO: s => s.chime(1), word: s => s.chime(2), lid: s => s.lid(), pressStart: s => s.pressStart(), tune: s => { s.tune(); s.playTune(); }, bounce: s => s.bounce(5), rustle: s => s.rustle(1), squeak: s => s.squeak(), clank: s => s.clank(), bone: s => s.bone(1), allBones: s => s.bone(12, true), zoomies: s => s.zoomies(), dig: s => s.dig(), crickets: s => { s.crickets(1); s.night.g.gain.cancelScheduledValues(0); s.night.g.gain.value = .07; }, nothing: () => {} };
  const PAWS = ['grass', 'stone', 'driveway', 'mulch'];      // every step is a little different, so these are the mean of twelve
  for (const [n, play] of Object.entries(plays).flatMap(e => Array(PAWS.includes(e[0]) ? 12 : 1).fill(e))) {
    const off = new OfflineAudioContext(2, 44100 * 1.5, 44100); off.resume = () => Promise.resolve(); window.AudioContext = function () { return off; };
    const s = new Sound(wavs); Object.defineProperty(s, 'on', { get: () => true }); s.start(); while (s.barks.length < 2) await new Promise(r => setTimeout(r, 10)); if (n !== 'nothing') s.air.gain.value = 0; play(s);
    const b = await off.startRendering(), d = b.getChannelData(0), e = b.getChannelData(1); let peak = 0, zc = 0, en = 0, hi = 0;
    for (let i = 1; i < d.length; i++) { const v = d[i] + e[i]; peak = Math.max(peak, Math.abs(d[i]), Math.abs(e[i])); en += v * v; const q = v - d[i - 1] - e[i - 1]; hi += q * q; }
    let last = 0; for (let i = 0; i < d.length; i++) if (Math.abs(d[i]) > peak * .1) last = i;
    (out[n] ||= []).push({ peak, brightness: Math.sqrt(hi / en) * 44100 / 6.283, ms: last / 44.1 });
  }
  for (const [n, l] of Object.entries(out)) { const mean = k => l.reduce((a, b) => a + b[k], 0) / l.length; out[n] = { peak: +Math.max(...l.map(q => q.peak)).toFixed(3), brightness: Math.round(mean('brightness')), ms: Math.round(mean('ms')) }; }
  return out;
});
console.table(r); const p = ['grass', 'mulch', 'driveway', 'stone'].map(k => r[k].brightness);
check(p[0] < p[2] && p[2] < p[3], 'paws: grass softest, driveway in between, stone sharpest'); check(Object.entries(r).every(([k, v]) => v.peak < 1 && (k === 'nothing' || v.peak > .02)), 'all audible, none clip');
await browser.close(); server.close(); process.exit();
