// Every sound is made here from noise and simple tones. No sound files.
import { clamp, lerp, rand } from './util.js';

const PAWS = {        // body: the thump. tick: nails or grit on top. tail: how long it rings on.
  grass: { thump: 95, thumpGain: .30, noise: 'lowpass', freq: 1250, q: .5, gain: .34, attack: .012, tail: .10 },
  mulch: { thump: 80, thumpGain: .34, noise: 'bandpass', freq: 800, q: .8, gain: .55, attack: .006, tail: .12, crunch: 1 },
  stone: { thump: 170, thumpGain: .22, noise: 'bandpass', freq: 3400, q: 1.6, gain: .50, attack: .001, tail: .035, nail: 1 },
  driveway: { thump: 120, thumpGain: .30, noise: 'bandpass', freq: 1900, q: .7, gain: .50, attack: .002, tail: .06, nail: .35 },
};

export class Sound {
  constructor() { this.ctx = null; this.muted = false; this.nextBird = 0; this.nextPant = 0; this.birds = []; }

  // Must run inside a tap, or iPhone keeps it silent.
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* older Safari */ }
    const c = this.ctx = new A({ latencyHint: 'interactive' });
    this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : .9;
    const press = c.createDynamicsCompressor(); press.threshold.value = -14; press.ratio.value = 5; press.release.value = .15;
    this.out.connect(press).connect(c.destination);

    const n = c.sampleRate * 2, buf = this.noise = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    // soft outdoor echo for birds and barks
    const len = c.sampleRate * 1.1, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const q = ir.getChannelData(ch); for (let i = 0; i < len; i++) q[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2) * (i < 900 ? i / 900 : 1); }
    this.echo = c.createConvolver(); this.echo.buffer = ir; const eg = c.createGain(); eg.gain.value = .35; this.echo.connect(eg).connect(this.out);

    this.wind(); this.nextBird = c.currentTime + .4;
    c.resume();
    c.onstatechange = () => { if (c.state === 'interrupted' && !document.hidden) c.resume(); };
  }
  sleep(yes) { if (this.ctx) yes ? this.ctx.suspend() : this.ctx.resume(); }
  toggle() { this.muted = !this.muted; if (this.ctx) this.out.gain.setTargetAtTime(this.muted ? 0 : .9, this.ctx.currentTime, .03); return this.muted; }
  get on() { return this.ctx && this.ctx.state === 'running' && !this.muted; }

  hiss(type, freq, q, gain, attack, tail, { to = this.out, slide, delay = 0 } = {}) {
    const c = this.ctx, t = c.currentTime + delay, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (slide) f.frequency.exponentialRampToValueAtTime(slide, t + attack + tail);
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + attack + tail);
    s.connect(f).connect(g).connect(to); s.start(t, Math.random() * 1.5, attack + tail + .03);
    s.onended = () => g.disconnect();
  }
  tone(type, from, to, gain, attack, tail, { out = this.out, delay = 0 } = {}) {
    const c = this.ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + attack + tail);
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + attack + tail);
    o.connect(g).connect(out); o.start(t); o.stop(t + attack + tail + .03); o.onended = () => g.disconnect();
  }

  paw(surface, speed, front) {
    if (!this.on) return;
    const p = PAWS[surface], v = 2.4 * lerp(.28, 1, clamp(speed / 7, 0, 1)) * rand(.8, 1.1) * (front ? 1 : .82), k = rand(.88, 1.14);
    this.tone('sine', p.thump * k * 1.5, p.thump * k * .6, p.thumpGain * v, .002, .06);
    this.hiss(p.noise, p.freq * k, p.q, p.gain * v, p.attack, p.tail * rand(.8, 1.2));
    if (p.nail) for (let i = 0; i < 2; i++) this.hiss('bandpass', rand(4800, 7000), 5, .5 * p.nail * v, .0006, .012, { delay: i * rand(.006, .016) });
    if (p.crunch) for (let i = 0; i < 3; i++) this.hiss('bandpass', rand(1200, 2800), 3, .22 * v, .001, .02, { delay: rand(.005, .06) });
  }
  jump(surface) { if (!this.on) return; this.paw(surface, 5, false); this.hiss('bandpass', 420, .8, .16, .05, .2, { slide: 1300 }); }
  land(surface, impact) {
    if (!this.on) return; const v = clamp(impact / 6, .3, 1.2);
    this.tone('sine', 130, 48, .55 * v, .003, .13); this.paw(surface, 4 + impact, true); this.paw(surface, 4 + impact, false);
    if (impact > 6) this.tone('triangle', 300, 170, .06, .01, .12, { delay: .04 });      // small "oof"
  }
  bonk() { if (this.on) { this.tone('sine', 190, 70, .4, .002, .12); this.hiss('lowpass', 500, .7, .3, .002, .08); } }
  skid(surface) { if (this.on) this.hiss('bandpass', surface === 'stone' || surface === 'driveway' ? 2600 : 900, .8, .16, .02, .16, { slide: 600 }); }
  rustle(v) { if (this.on) for (let i = 0; i < 3; i++) this.hiss('bandpass', rand(2200, 5600), .9, .16 * v, .015, rand(.06, .14), { delay: i * rand(.02, .05) }); }

  bark(muffled) {
    if (!this.on) return;
    const c = this.ctx, t = c.currentTime, k = rand(.93, 1.1), o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), drive = c.createWaveShaper(), sum = c.createGain();
    o.type = 'sawtooth'; o2.type = 'square';
    for (const [q, m] of [[o, 1], [o2, .5]]) {
      q.frequency.setValueAtTime(190 * k * m, t); q.frequency.exponentialRampToValueAtTime(400 * k * m, t + .035); q.frequency.exponentialRampToValueAtTime(330 * k * m, t + .09); q.frequency.exponentialRampToValueAtTime(130 * k * m, t + .22);
      q.connect(g); q.start(t); q.stop(t + .26);
    }
    const s = c.createBufferSource(), sg = c.createGain(); s.buffer = this.noise; sg.gain.value = .55; s.connect(sg).connect(g); s.start(t, Math.random(), .26);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(1, t + .014); g.gain.setValueAtTime(1, t + .07); g.gain.exponentialRampToValueAtTime(.001, t + .23);
    const curve = new Float32Array(257); for (let i = 0; i < 257; i++) curve[i] = Math.tanh((i / 128 - 1) * 2.6); drive.curve = curve; g.connect(drive);
    // the mouth: three ringing bands that open and close
    for (const [f0, f1, q, a] of [[420, 760, 4, 1], [950, 1500, 5, .7], [2300, 2700, 5, .26]]) {
      const f = c.createBiquadFilter(), fg = c.createGain(); f.type = 'bandpass'; f.Q.value = q; fg.gain.value = a * (muffled && f0 > 500 ? .15 : 1);
      f.frequency.setValueAtTime(f0, t); f.frequency.linearRampToValueAtTime(f1, t + .06); f.frequency.linearRampToValueAtTime(f0 * .9, t + .22); drive.connect(f).connect(fg).connect(sum);
    }
    sum.gain.value = muffled ? .5 : 1.15; sum.connect(this.out); sum.connect(this.echo); o.onended = () => sum.disconnect();
    this.tone('sine', 150 * k, 70, .45, .004, .12);
  }

  bounce(v) { if (this.on) { v = 2.2 * clamp(v / 6, .05, 1); this.tone('sine', 520 * rand(.95, 1.05), 210, .4 * v, .001, .07); this.hiss('bandpass', 1500, 1, .35 * v, .001, .03); } }
  grabBall() { if (this.on) { this.hiss('lowpass', 900, .8, .4, .002, .05); this.tone('triangle', 700, 1150, .13, .01, .09, { delay: .03 }); } }
  dropBall() { if (this.on) this.hiss('bandpass', 700, 1, .25, .004, .06); }
  throwBall() { if (this.on) { this.tone('sine', 900, 1500, .07, .03, .16); this.tone('sine', 1500, 1250, .07, .02, .22, { delay: .2 }); this.hiss('bandpass', 500, .8, .22, .08, .25, { slide: 1700 }); } }

  wind() {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = this.air = c.createGain(), l = c.createOscillator(), lg = c.createGain();
    s.buffer = this.noise; s.loop = true; f.type = 'lowpass'; f.frequency.value = 420; g.gain.value = .035; l.frequency.value = .09; lg.gain.value = .014;
    l.connect(lg).connect(g.gain); s.connect(f).connect(g).connect(this.out); s.start(); l.start();
    // air past the ears at a sprint
    const s2 = c.createBufferSource(), f2 = c.createBiquadFilter(); this.rush = c.createGain(); s2.buffer = this.noise; s2.loop = true;
    f2.type = 'bandpass'; f2.frequency.value = 650; f2.Q.value = .5; this.rush.gain.value = 0; s2.connect(f2).connect(this.rush).connect(this.out); s2.start(0, .7);
  }

  bird() {
    const c = this.ctx, pan = c.createStereoPanner ? c.createStereoPanner() : c.createGain(), g = c.createGain(), far = rand(.25, 1);
    if (pan.pan) pan.pan.value = rand(-.9, .9);
    g.gain.value = .3 * far; g.connect(pan); pan.connect(this.out); pan.connect(this.echo);
    const note = (at, f0, f1, len, a = 1) => this.tone('sine', f0, f1, .5 * a, len * .3, len * .7, { out: g, delay: at });
    const kind = Math.floor(Math.random() * 5), k = rand(.92, 1.08); let end = 1;
    if (kind === 0) { const n = 3 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i++) { note(i * .24, 3600 * k, 2300 * k, .17); } end = n * .24; }                    // cardinal, sliding down
    if (kind === 1) { for (let i = 0; i < 3; i++) note(i * .5 + rand(0, .05), rand(2000, 2600) * k, rand(2400, 3200) * k, .16), note(i * .5 + .2, rand(2600, 3000) * k, rand(1900, 2300) * k, .16); end = 1.5; }   // robin, cheerup cheerily
    if (kind === 2) { note(0, 3900 * k, 3800 * k, .38, .8); note(.44, 3300 * k, 3250 * k, .45, .8); end = 1; }                                                            // chickadee, fee-bee
    if (kind === 3) { const n = 8 + Math.floor(Math.random() * 7); for (let i = 0; i < n; i++) note(i * .062, 5200 * k, 4300 * k, .045, .6); end = n * .062; }               // sparrow trill
    if (kind === 4) { for (let i = 0; i < 3; i++) note(i * .55 + (i ? .12 : 0), 640 * k * (i ? .92 : 1), 560 * k, .42, .55); end = 1.8; }                                  // mourning dove
    setTimeout(() => { g.disconnect(); pan.disconnect(); }, (end + 2) * 1000);
  }

  update(dog, dt) {
    if (!this.on) return;
    const t = this.ctx.currentTime;
    this.rush.gain.setTargetAtTime(clamp((dog.speed - 3) / 4, 0, 1) * .055, t, .12);
    if (t > this.nextBird) { this.bird(); this.nextBird = t + (Math.random() < .3 ? rand(.3, .9) : rand(1.6, 5)); }
    if (dog.puffed > .3 && dog.speed < 3.5 && !dog.holding && t > this.nextPant) {
      this.inhale = !this.inhale; this.hiss('bandpass', this.inhale ? 1500 : 1050, 1.1, .055 * dog.puffed, .04, .1); this.nextPant = t + .163;
    }
  }
}
