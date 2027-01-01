// Every sound is made here from noise and simple tones, except Ro's bark, which is really her.
import { clamp, lerp, rand } from './util.js';

const PAWS = {        // body: the thump. tick: nails or grit on top. tail: how long it rings on.
  grass: { thump: 95, thumpGain: .30, noise: 'lowpass', freq: 1250, q: .5, gain: .34, attack: .012, tail: .10 },
  mulch: { thump: 80, thumpGain: .34, noise: 'bandpass', freq: 800, q: .8, gain: .55, attack: .006, tail: .12, crunch: 1 },
  stone: { thump: 170, thumpGain: .22, noise: 'bandpass', freq: 3400, q: 1.6, gain: .50, attack: .001, tail: .035, nail: 1 },
  driveway: { thump: 120, thumpGain: .30, noise: 'bandpass', freq: 1900, q: .7, gain: .50, attack: .002, tail: .06, nail: .35 },
};

// Title tune, eighth notes, eight to a bar (0 is a rest), and what goes under each bar: bass, then two chord notes.
const TUNE = [
  76, 0, 79, 81, 0, 79, 76, 0,   72, 0, 74, 76, 0, 0, 67, 0,   77, 0, 81, 84, 0, 81, 77, 0,   79, 0, 0, 74, 76, 74, 0, 0,
  76, 0, 79, 81, 0, 84, 83, 0,   81, 0, 76, 79, 0, 0, 72, 0,   74, 77, 0, 81, 79, 0, 71, 74,   72, 0, 79, 0, 84, 0, 0, 0,
];
const CHORDS = [[48, 64, 67], [45, 60, 64], [53, 65, 69], [43, 62, 67], [48, 64, 67], [45, 60, 64], [43, 62, 65], [48, 64, 67]];

export class Sound {
  constructor(barks = []) { this.ctx = null; this.barkFiles = barks; this.barks = []; this.song = null; this.muted = false; this.nextBird = 0; this.nextPant = 0; this.birds = []; }

  // Must run inside a tap, or iPhone keeps it silent.
  start() {
    this.beatSilentSwitch(); if (this.ctx) { this.ctx.resume(); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    const c = this.ctx = new A({ latencyHint: 'interactive' }); this.beatSilentSwitch();
    this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : .9;
    const press = c.createDynamicsCompressor(); press.threshold.value = -14; press.ratio.value = 5; press.release.value = .15;
    this.out.connect(press).connect(c.destination);

    const n = c.sampleRate * 2, buf = this.noise = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    // soft outdoor echo for birds and barks
    const len = c.sampleRate * 1.1, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const q = ir.getChannelData(ch); for (let i = 0; i < len; i++) q[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2) * (i < 900 ? i / 900 : 1); }
    this.echo = c.createConvolver(); this.echo.buffer = ir; const eg = c.createGain(); eg.gain.value = .35; this.echo.connect(eg).connect(this.out);

    for (const f of this.barkFiles) c.decodeAudioData(f.slice(0), b => this.barks.push(b), e => console.error('bark did not load', e));
    this.wind(); this.nextBird = c.currentTime + 6;       // birds wait for the intro
    c.resume();
    c.onstatechange = () => { if (c.state === 'interrupted' && !document.hidden) c.resume(); };
  }
  // iPhone's silent switch mutes game sound but not media. Ask to count as media, and since a page inside
  // another page may be refused, also loop a moment of silence in a real audio player, which has the same effect.
  beatSilentSwitch() {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* older Safari */ }
    if (!this.ctx) return;
    if (!this.hush) {
      const rate = this.ctx.sampleRate, n = Math.round(rate / 2), b = new Uint8Array(44 + n * 2), d = new DataView(b.buffer), word = (at, s) => { for (let i = 0; i < 4; i++) b[at + i] = s.charCodeAt(i); };
      word(0, 'RIFF'); d.setUint32(4, 36 + n * 2, true); word(8, 'WAVE'); word(12, 'fmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, rate, true); d.setUint32(28, rate * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); word(36, 'data'); d.setUint32(40, n * 2, true);
      let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
      this.hush = new Audio('data:audio/wav;base64,' + btoa(s)); this.hush.loop = true; this.hush.setAttribute('playsinline', ''); this.hush.setAttribute('x-webkit-airplay', 'deny');
    }
    this.hush.play().catch(() => { /* the next touch tries again */ });
  }
  get awake() { return this.ctx?.state === 'running' && !this.hush?.paused; }
  sleep(yes) { if (!this.ctx) return; if (yes) { this.ctx.suspend(); this.hush?.pause(); } else { this.ctx.resume(); this.hush?.play().catch(() => {}); } }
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

  // Her own bark, never quite the same twice, with a little of it echoing round the yard.
  bark() {
    if (!this.on || !this.barks.length) return;
    const c = this.ctx, s = c.createBufferSource(), g = c.createGain(), e = c.createGain();
    s.buffer = this.barks[Math.floor(Math.random() * this.barks.length)]; s.playbackRate.value = rand(.94, 1.06); g.gain.value = .85; e.gain.value = .4;
    s.connect(g); g.connect(this.out); g.connect(e).connect(this.echo); s.start(); s.onended = () => { g.disconnect(); e.disconnect(); };
  }

  // rubbery: a low thud with a little ring
  bounce(v) { if (this.on) { v = 2 * clamp(v / 6, .05, 1); this.tone('sine', 250 * rand(.95, 1.05), 105, .5 * v, .001, .1); this.tone('triangle', 610, 480, .07 * v, .001, .06); this.hiss('lowpass', 900, .8, .3 * v, .001, .03); } }
  knock(speed) { if (this.on) { const v = clamp(speed / 9, .4, 1); this.tone('sine', 330, 120, .7 * v, .002, .1); this.hiss('bandpass', 700, .8, .5 * v, .002, .05); } }
  kick() { if (this.on) { this.tone('sine', 260, 90, .7, .002, .13); this.hiss('bandpass', 500, .8, .22, .06, .25, { slide: 1500, delay: .02 }); } }
  // the side gate: a dry little squeak from the hinge, then a light clank as the latch drops. v: quieter from far away
  squeak(v = 1) {
    if (!this.on) return; const k = rand(.94, 1.07);
    for (const [at, f0, f1, len, a] of [[0, 980, 1420, .11, .7], [.12, 1250, 1900, .16, 1]]) {
      this.tone('triangle', f0 * k, f1 * k, .13 * a * v, .02, len, { delay: at }); this.tone('sawtooth', f0 * k * 1.006, f1 * k * 1.012, .022 * a * v, .02, len, { delay: at });
      this.hiss('bandpass', f0 * 2.4 * k, 6, .16 * a * v, .015, len, { delay: at, slide: f1 * 2.4 * k });
    }
  }
  clank(v = 1) {
    if (!this.on) return; const k = rand(.96, 1.05);
    for (const at of [0, .075]) {
      const a = v * (at ? .45 : 1); this.hiss('bandpass', 3200, 1.4, .5 * a, .001, .025, { delay: at }); this.tone('sine', 210, 130, .22 * a, .001, .06, { delay: at });
      for (const [f, g, len] of [[1130, .13, .22], [1890, .10, .17], [2960, .07, .12], [4370, .045, .07]]) this.tone('sine', f * k, f * k * .995, g * a, .001, len, { delay: at });
    }
  }
  // a found bone: two quick bells, a step higher each time, and a little run up for the last one
  bone(n, all) {
    if (!this.on) return; const k = 69 + [0, 2, 4, 7, 9][n % 5] + 12 * Math.floor(n % 10 / 5);
    this.tone('triangle', 520, 900, .12, .004, .05); this.bell(k, .2, .3, .03); this.bell(k + 7, .2, .5, .11);
    if (all) [72, 76, 79, 84, 88, 91].forEach((q, i) => this.bell(q, .2, .6, .3 + i * .09));
  }
  // claws raking through mulch
  dig() { if (this.on) { const k = rand(.85, 1.15); this.hiss('bandpass', 700 * k, .9, .42, .012, .07, { slide: 1900 * k }); this.tone('sine', 120 * k, 60, .2, .004, .05); for (let i = 0; i < 2; i++) this.hiss('bandpass', rand(1400, 3000), 3, .2, .001, .02, { delay: rand(.02, .08) }); } }
  zoomies() { if (this.on) { this.tone('triangle', 300, 1250, .16, .05, .4); [76, 79, 83, 88].forEach((k, i) => this.bell(k, .18, .3, .2 + i * .07)); } }
  click() { if (this.on) this.tone('triangle', 900, 1250, .16, .003, .06); }

  // ---------- title music, all bells: a clear tone, its octave, and a glassy edge that dies away first
  bell(note, gain, len, delay = 0, out = this.out) {
    const f = 440 * 2 ** ((note - 69) / 12);
    this.tone('sine', f, f, gain, .003, len, { out, delay }); this.tone('sine', f * 2, f * 2, gain * .32, .002, len * .55, { out, delay }); this.tone('sine', f * 5.2, f * 5.2, gain * .10, .001, len * .16, { out, delay });
  }
  chime(n) {
    if (!this.on) return;
    if (n < 2) { this.tone('sine', 150, 52, .55, .003, .14); this.bell(n ? 76 : 67, .34, .9); this.bell(n ? 83 : 74, .14, .7, .03); this.tone('triangle', n ? 420 : 320, n ? 760 : 560, .10, .02, .16, { delay: .05 }); return; }
    [69, 72, 74, 79, 81, 86].forEach((k, i) => this.bell(k, .20, .5, i * .055));
  }
  lid() { if (this.on) { this.hiss('bandpass', 500, .7, .20, .12, .3, { slide: 2600 }); this.bell(88, .10, 1.1, .1); this.bell(91, .08, 1.1, .2); } }
  pressStart() { if (this.on) { [72, 76, 79, 84].forEach((k, i) => this.bell(k, .26, .45, i * .06)); this.hiss('bandpass', 1800, .7, .14, .08, .22, { slide: 500 }); } }

  tune() {
    if (!this.ctx || this.song) return;
    const g = this.ctx.createGain(); g.gain.value = .55; g.connect(this.out); this.song = { g, next: this.ctx.currentTime + .25, i: 0 };
  }
  endTune() { const s = this.song; if (!s) return; this.song = null; s.g.gain.setTargetAtTime(0, this.ctx.currentTime, .28); setTimeout(() => s.g.disconnect(), 2500); }
  playTune() {
    const s = this.song, now = this.ctx.currentTime; if (!s) return;
    if (s.next < now) s.next = now + .05;                                    // came back from another app
    while (s.next < now + .35) {
      const i = s.i % TUNE.length, bar = Math.floor(i / 8) % CHORDS.length, [root, ...up] = CHORDS[bar], at = s.next - now, k = i % 8;
      if (TUNE[i]) this.bell(TUNE[i], .24, .55, at, s.g);
      if (k === 0 || k === 5) this.tone('triangle', 440 * 2 ** ((root - 69) / 12), 440 * 2 ** ((root - 69) / 12), .30, .005, .3, { out: s.g, delay: at });
      if (k === 2 || k === 6) for (const n of up) this.bell(n, .055, .22, at, s.g);
      if (k % 2) this.hiss('highpass', 7000, .7, .022, .001, .03, { to: s.g, delay: at });
      s.i++; s.next += s.i % 2 ? .29 : .22;                                   // a bit of a skip in its step
    }
  }

  // Night: three crickets, each at its own pitch and pace, on a loop that is made once. night: 0 to 1.
  crickets(night) {
    const c = this.ctx, v = clamp((night - .6) / .3, 0, 1);
    if (!this.night) {
      if (!v) return;
      const len = 6, n = c.sampleRate * len, b = c.createBuffer(2, n, c.sampleRate), s = c.createBufferSource(), g = c.createGain(), [L, R] = [b.getChannelData(0), b.getChannelData(1)];
      for (const [f, every, pulses, pan, a] of [[4350, .6, 3, .2, 1], [4720, .75, 4, .8, .7], [3980, 1, 2, .55, .55]]) for (let k = 0; k * every < len - .3; k++) {
        const loud = a * rand(.75, 1), late = rand(0, .04); if (Math.random() < .12) continue;                       // now and then one misses a beat
        for (let p = 0; p < pulses; p++) for (let i = 0, from = Math.floor((k * every + late + p * .042) * c.sampleRate), m = Math.floor(.026 * c.sampleRate); i < m; i++) { const x = Math.sin(Math.PI * i / m) ** 2 * Math.sin(6.2832 * f * i / c.sampleRate) * loud; L[from + i] += x * (1 - pan); R[from + i] += x * pan; }
      }
      s.buffer = b; s.loop = true; g.gain.value = 0; s.connect(g).connect(this.out); s.start(); this.night = { s, g };
    }
    this.night.g.gain.setTargetAtTime(v * .07, c.currentTime, .8);
    if (night < .3) { this.night.s.stop(c.currentTime + 4); this.night = null; }
  }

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

  update(dog, dt, night = 0) {
    if (this.ctx?.state === 'running') this.crickets(night);
    if (this.song && this.ctx.state === 'running') this.playTune();
    if (!this.on) return;
    const t = this.ctx.currentTime;
    this.rush.gain.setTargetAtTime(clamp((dog.speed - 3) / 4, 0, 1) * .055, t, .12);
    if (t > this.nextBird) { if (night < .5) this.bird();                                 // the birds sleep
      this.nextBird = t + (Math.random() < .3 ? rand(.3, .9) : rand(1.6, 5)); }
    if (dog.puffed > .3 && dog.speed < 3.5 && t > this.nextPant) {
      this.inhale = !this.inhale; this.hiss('bandpass', this.inhale ? 1500 : 1050, 1.1, .055 * dog.puffed, .04, .1); this.nextPant = t + .163;
    }
  }
}
