import * as THREE from '../vendor/three/three.module.js';
import { initPhysics, Physics, STEP } from './physics.js';
import { makeTerrain } from './terrain.js';
import { Dog } from './dog.js';
import { buildDog } from './dogmodel.js';
import { DogAnimator } from './doganim.js';
import { FollowCamera } from './camera.js';
import { Input } from './input.js';
import { Particles } from './particles.js';
import { TennisBall } from './ball.js';
import { Sound } from './audio.js';
import { download, unpack, loadPlace, addSolids, leaves } from './scene.js';
import { surfaceAt } from './surfaces.js';
import { clamp, ease, lerp, smooth, wrap } from './util.js';

const $ = id => document.getElementById(id);
const el = Object.fromEntries(['left', 'right', 'stick', 'knob', 'sprint', 'jump', 'bark', 'ball', 'mute'].map(k => [k, $(k)]));
const params = new URLSearchParams(location.search);

// ---------- loading, with honest progress
const PAW = '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="16" rx="5.4" ry="4.6"/><ellipse cx="4.6" cy="10.6" rx="2.2" ry="2.9"/><ellipse cx="9.2" cy="6" rx="2.2" ry="3.1"/><ellipse cx="14.8" cy="6" rx="2.2" ry="3.1"/><ellipse cx="19.4" cy="10.6" rx="2.2" ry="2.9"/></svg>';
$('paws').innerHTML = PAW.repeat(10);
const done = { model: 0, physics: 0, build: 0 };
function progress(part, v, words = 'Fetching the yard') {
  done[part] = v;
  const p = Math.floor((done.model * .88 + done.physics * .06 + done.build * .06) * 100);
  $('loadtext').textContent = `${words}, ${p}%`;
  [...$('paws').children].forEach((e, i) => e.classList.toggle('on', p >= (i + 1) * 10 - 2));
}
$('upright').addEventListener('click', () => document.body.classList.add('upright'));     // for apps that do not rotate
const breathe = () => new Promise(r => setTimeout(r, 0));

async function boot() {
  const place3d = document.body.dataset.model || 'house_and_yard.glb';
  const [file, json] = await Promise.all([
    download(place3d, (n, all) => progress('model', n / all)),
    fetch('world.json').then(r => { if (!r.ok) throw new Error('world.json: ' + r.status); return r.json(); }),
    initPhysics().then(() => progress('physics', 1)),
  ]);

  progress('build', .1, 'Waking the dog'); await breathe();
  const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
  const scene = new THREE.Scene(), cam3 = new THREE.PerspectiveCamera(54, 2, .07, 260);
  const place = await loadPlace(scene, renderer, place3d.endsWith('.json') ? unpack(file) : file);
  progress('build', .4, 'Waking the dog'); await breathe();
  const terrain = makeTerrain(json), physics = new Physics(terrain);
  addSolids(place, physics, terrain); physics.step();
  progress('build', .7, 'Waking the dog'); await breathe();

  // These lights reach only the dog and the ball. The place is already lit and ignores them.
  const skyLight = new THREE.HemisphereLight('#eef4ff', '#93955f', 2.15), sun = new THREE.DirectionalLight('#fff1d6', 1.75);
  sun.position.set(-3, 6, 4); scene.add(skyLight, sun);

  const start = terrain.spots.front_lawn, door = terrain.spots.front_door;
  const face = Math.atan2(door[0] - start[0], door[2] - start[2]);
  const dog = new Dog(terrain, physics, start[0], start[2], face); dog.still = 9;
  const model = buildDog(); scene.add(model.root);
  const anim = new DogAnimator(model, terrain), follow = new FollowCamera(cam3, physics, terrain);
  follow.snap(start[0], dog.pos.y, start[2], face);
  const bits = new Particles(scene, terrain), sound = new Sound(), input = new Input(el);
  const ball = new TennisBall(scene, physics, terrain, start[0] + Math.sin(face) * 3.1 + .9, start[2] + Math.cos(face) * 3.1);
  const shadows = [blob(scene, .66, 1.2, .62), blob(scene, .17, .17, .6)];
  const shade = shadeMap(place);

  // ---------- size and sharpness
  const cap = Math.min(window.devicePixelRatio || 1, 2); let ratio = +params.get('ratio') || cap;
  function resize() {
    const w = innerWidth, h = innerHeight; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false);
    cam3.aspect = w / h; cam3.updateProjectionMatrix();
  }
  addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 250)); resize();
  // If the phone cannot keep up, draw slightly fewer pixels instead of dropping frames.
  let slow = 0, frames = 0;
  function watchSpeed(dt) {
    if (params.has('ratio') || dt > .2) return;
    slow += dt; if (++frames < 90) return;
    const avg = slow / frames; slow = frames = 0;
    if (avg > 1 / 50 && ratio > 1) { ratio = Math.max(1, ratio - .25); resize(); }
  }

  // ---------- one step of the game
  let playing = false, spare = 0, last = performance.now(), rustleWait = 0, dustWait = 0, light = 1;
  const at = new THREE.Vector3(), v = new THREE.Vector3();

  function react(events) {
    for (const e of events) {
      const p = dog.pos, s = dog.surface;
      if (e.type === 'jump') { anim.jump(); sound.jump(s); bits.kick(s, p.x, p.y, p.z, -dog.vx * .2, -dog.vz * .2, 7, 1.8); bits.puff(s, p.x, p.y, p.z, 0, 0, 2, .25); }
      if (e.type === 'land') {
        anim.land(e.impact); sound.land(s, e.impact); follow.shake = clamp(e.impact / 8, 0, 1);
        bits.kick(s, p.x, p.y, p.z, dog.vx * .15, dog.vz * .15, Math.round(6 + e.impact * 2), 1 + e.impact * .22, 1.1); bits.puff(s, p.x, p.y, p.z, 0, 0, 5, .4);
      }
      if (e.type === 'bonk') { sound.bonk(); follow.shake = .7; anim.squash.v -= 1; }
    }
    events.length = 0;
  }
  function reactBall() {
    for (const e of ball.events) {
      if (e.type === 'bounce') { const d = Math.max(1, ball.pos.distanceTo(cam3.position)); sound.bounce(e.hit / Math.sqrt(d)); if (e.hit > 2.5) bits.kick(surfaceAt(ball.pos.x, ball.pos.z), ball.pos.x, ball.pos.y - .04, ball.pos.z, 0, 0, 4, .9, .4); }
      if (e.type === 'grab') { sound.grabBall(); anim.dip = .75; anim.happy = 1; buzz(12); }
      if (e.type === 'drop') sound.dropBall();
      if (e.type === 'throw') { sound.throwBall(); anim.happy = 1; }
    }
    ball.events.length = 0;
  }

  let drawn = 0; const every = +params.get('every') || 1;      // tests on slow machines can skip drawing
  function frame(now) {
    requestAnimationFrame(frame);
    const real = (now - last) / 1000; last = now; if (real <= 0) return;
    const dt = Math.min(real, .1); watchSpeed(real);
    advance(dt); if (++drawn % every === 0) renderer.render(scene, cam3);
  }

  function advance(dt) {
    input.read();
    const lx = input.lookX, ly = input.lookY; input.lookX = input.lookY = 0;
    if (playing) { if (lx || ly) follow.look(lx, ly); } else { input.x = input.y = 0; input.jump = input.bark = input.ball = false; }
    if (input.take('mute')) document.body.classList.toggle('muted', sound.toggle());
    if (playing && input.take('bark')) { anim.bark(); sound.bark(ball.held); }
    if (playing && input.take('ball')) ball.press(dog, follow.yaw);

    spare += dt;
    while (spare >= STEP) {
      spare -= STEP;
      dog.holding = ball.held;
      dog.update({ x: input.x, y: input.y, sprint: input.sprint, jump: input.take('jump'), camYaw: follow.yaw }, STEP);
      if (!playing) dog.still = 9;
      physics.step(); ball.update(dog, STEP); react(dog.events); reactBall();
    }
    const a = spare / STEP, q = dog.prev;
    at.set(lerp(q.x, dog.pos.x, a), lerp(q.y, dog.pos.y + dog.stepOffset, a), lerp(q.z, dog.pos.z, a));
    const heading = q.heading + wrap(dog.heading - q.heading) * a;

    const interest = !playing ? cam3.position : ball.held ? null : ball.pos;
    anim.update(dog, at.x, at.y, at.z, heading, dt, { look: interest, holding: ball.held });
    ball.draw(model.mouth, a, dt);
    follow.update(dog, at.x, at.y, at.z, heading, input.looking, playing, dt);

    // paws on the ground: sound, and whatever they throw up
    const run = smooth(3.4, 6.8, dog.speed);
    for (const s of anim.steps) {
      const kind = surfaceAt(s.x, s.z); if (playing) sound.paw(kind, Math.max(dog.speed, 1.2), s.front);
      if (run > .05) {
        const b = -.32; bits.kick(kind, s.x, s.y, s.z, dog.vx * b, dog.vz * b, Math.round((s.front ? 6 : 14) * run + .4), 1.6 + run * 1.3, .55);
        if (!s.front) bits.puff(kind, s.x, s.y, s.z, dog.vx * b, dog.vz * b, 1, .2 + .2 * run);
      }
    }
    if (dog.skid > .5 && dog.grounded && (dustWait -= dt) < 0) {
      dustWait = .035; const s = Math.sin(heading), c = Math.cos(heading), side = Math.random() < .5 ? .08 : -.08;
      bits.kick(dog.surface, at.x + s * .25 + c * side, at.y, at.z + c * .25 - s * side, dog.vx * .45, dog.vz * .45, 3, 1.4, .6); bits.puff(dog.surface, at.x + s * .2, at.y, at.z + c * .2, dog.vx * .3, dog.vz * .3, 1, .3);
      if (Math.random() < .3) sound.skid(dog.surface);
    }
    // bushes
    const rustling = dog.bush * smooth(.2, 1.5, dog.speed);
    if (rustling > .2 && (rustleWait -= dt) < 0) {
      rustleWait = rand2(.10, .2); sound.rustle(rustling);
      bits.kick('leaf', at.x + rand2(-.25, .25), at.y + rand2(.25, .6), at.z + rand2(-.25, .25), dog.vx * .2, dog.vz * .2, 3, 1.3, .8);
    }
    leaves.time.value += dt; const u = leaves.dog.value; u.x = at.x; u.y = at.y; u.z = at.z; u.w += (Math.max(dog.bush * .35, rustling) - u.w) * ease(8, dt);

    bits.update(dt, cam3); sound.update(dog, dt);
    place2(shadows[0], at.x, at.z, heading, terrain, dog.pos.y + dog.stepOffset, terrain.groundSmooth(at.x, at.z));
    const bp = ball.mesh.position; shadows[1].visible = !ball.held; place2(shadows[1], bp.x, bp.z, 0, terrain, bp.y - .05, terrain.groundSmooth(bp.x, bp.z));

    light += (shade(at.x, at.z) - light) * ease(4, dt); skyLight.intensity = 2.15 * lerp(light, 1, .35); sun.intensity = 1.75 * light;
    model.root.visible = follow.room > .5;
    if (playing) hud(dt);
  }

  // ---------- on-screen helpers
  let word = '';
  const finder = $('finder'), arrow = finder.querySelector('i');
  function hud() {
    const w = ball.action(dog); if (w !== word) { word = w; $('ballword').textContent = w; el.ball.classList.toggle('near', w !== 'Throw'); }
    const far = ball.distance(dog); v.copy(ball.mesh.position).project(cam3);
    const behind = v.z > 1, W = innerWidth, H = innerHeight; let x = (behind ? -v.x : v.x) * W / 2, y = (behind ? v.y : -v.y) * H / 2;
    const mx = W / 2 - 34, my = H / 2 - 34, off = behind || Math.abs(x) > mx || Math.abs(y) > my, show = !ball.held && (off || far > 6);
    finder.classList.toggle('show', show); if (!show) return;
    let turn = Math.PI / 2;
    if (off) {
      const k = Math.max(Math.abs(x) / mx, Math.abs(y) / my, .001); turn = Math.atan2(y, x);
      if (behind || k > 1) { x /= k; y /= k; }
      if (y > -H * .06) x = clamp(x, 170 - W / 2, W / 2 - 220);      // stay out from under the thumbs
    } else y -= 26;
    arrow.style.setProperty('--turn', turn + 'rad');
    finder.style.transform = `translate(${(x + W / 2).toFixed(1)}px, ${(y + H / 2).toFixed(1)}px)`;
  }

  $('start').addEventListener('click', () => {
    sound.start(); playing = true; dog.still = 0; document.body.classList.add('playing'); input.clear();
    setTimeout(() => { anim.bark(); sound.bark(false); }, 380);
  });
  // iPhone can silence sound after a call or a lock screen, any touch brings it back
  addEventListener('pointerup', () => playing && sound.ctx?.state !== 'running' && sound.start());
  document.addEventListener('visibilitychange', () => { last = performance.now(); if (playing) sound.sleep(document.hidden); });

  progress('build', .9, 'Waking the dog'); await breathe();
  advance(STEP); await renderer.compileAsync(scene, cam3); renderer.render(scene, cam3);
  progress('build', 1, 'Ready'); document.body.classList.replace('loading', 'ready');
  last = performance.now(); requestAnimationFrame(frame);
  window.game = { dog, ball, input, follow, anim, terrain, sound, renderer, advance, scene, camera: cam3, get ratio() { return ratio; }, set ratio(r) { ratio = r; resize(); } };   // for tests
}

const rand2 = (a, b) => a + Math.random() * (b - a);
const buzz = ms => { try { navigator.vibrate?.(ms); } catch { /* not on iPhone */ } };

// soft patch under the dog and ball so they sit on the ground
function blob(scene, w, l, dark) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(10,14,6,1)'); r.addColorStop(.4, 'rgba(10,14,6,.7)'); r.addColorStop(1, 'rgba(10,14,6,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: dark, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  m.userData.dark = dark; m.renderOrder = 2; m.frustumCulled = false; scene.add(m); return m;
}
const n1 = new THREE.Vector3(), q1 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
function place2(m, x, z, turn, t, y, ground) {
  const e = .2, dx = clamp((t.groundSmooth(x + e, z) - t.groundSmooth(x - e, z)) / (2 * e), -.9, .9), dz = clamp((t.groundSmooth(x, z + e) - t.groundSmooth(x, z - e)) / (2 * e), -.9, .9);
  const up = Math.max(0, y - ground), k = 1 + up * .35;
  m.position.set(x, ground + .02, z); m.quaternion.setFromUnitVectors(UP, n1.set(-dx, 1, -dz).normalize()).multiply(q1.setFromAxisAngle(UP, turn));
  m.scale.set(k, 1, k); m.material.opacity = m.userData.dark * clamp(1 - up * .55, .15, 1);
}

// The lawn photo already has sun and tree shade in it. Read it so the dog dims in the shade too.
function shadeMap(place) {
  const img = place.getObjectByName('ground')?.material.map?.image, w = 92, h = 172; let d = null;
  try { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, w, h); d = g.getImageData(0, 0, w, h).data; } catch { /* leave it sunny */ }
  return (x, z) => {
    const s = surfaceAt(x, z); if (s !== 'grass' || !d) return s === 'mulch' ? .82 : .95;
    const u = clamp(Math.floor((x * .0356613 + .5) * w), 0, w - 1), v = clamp(Math.floor((z * .01907465 + .627907) * h), 0, h - 1), i = (v * w + u) * 4;
    return lerp(.68, 1.08, smooth(45, 125, (d[i] * .3 + d[i + 1] * .6 + d[i + 2] * .1)));
  };
}

boot().catch(e => { console.error(e); $('loadtext').textContent = 'The yard did not load. Check your connection and reload the page.'; });
