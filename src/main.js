import * as THREE from '../vendor/three/three.module.js';
import { initPhysics, Physics, STEP } from './physics.js';
import { makeTerrain } from './terrain.js';
import { Dog } from './dog.js';
import { loadDog } from '../real_dog.js';
import { FollowCamera } from './camera.js';
import { Input, TRICKS } from './input.js';
import { Title } from './title.js';
import { Particles } from './particles.js';
import { RedBall } from './ball.js';
import { Sound } from './audio.js';
import { fetchAll, loadModel, loaderOf, loadPlace, addSolids, fadeAlone, leaves } from './scene.js';
import { surfaceAt, layGround } from './surfaces.js';
import { Gate } from '../gate.js';
import { RealGround } from '../real_ground.js';
import { RealLight } from '../real_light.js';
import { Finder } from './finder.js';
import { Bones } from './bones.js';
import { clamp, ease, lerp, smooth, wrap } from './util.js';

const $ = id => document.getElementById(id);
const el = Object.fromEntries(['left', 'right', 'stick', 'knob', 'sprint', 'jump', 'bark', 'ball', 'mute', 'sky', 'tricks', 'dig', ...TRICKS].map(k => [k, $(k)]));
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
  const [files, json] = await Promise.all([
    fetchAll('packed' in document.body.dataset, v => progress('model', v)),
    fetch('world.json').then(r => { if (!r.ok) throw new Error('world.json: ' + r.status); return r.json(); }),
    initPhysics().then(() => progress('physics', 1)),
  ]);

  progress('build', .1, 'Waking Ro'); await breathe();
  const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
  const scene = new THREE.Scene(), cam3 = new THREE.PerspectiveCamera(54, 2, .07, 260);
  const place = await loadPlace(scene, renderer, files['house_and_yard.glb']);
  progress('build', .4, 'Waking Ro'); await breathe();
  const terrain = makeTerrain(json), physics = new Physics(terrain), gate = new Gate(place); layGround(json); fadeAlone(gate.part);
  addSolids(place, physics, terrain); physics.step();
  progress('build', .7, 'Waking Ro'); await breathe();
  const cover = new RealGround(THREE, scene, place);

  const start = terrain.spots.front_lawn, door = terrain.spots.front_door;
  const face = Math.atan2(door[0] - start[0], door[2] - start[2]);
  const dog = new Dog(terrain, physics, start[0], start[2], face);
  const ro = await loadDog({ THREE, GLTFLoader: loaderOf(files['dog.glb']), url: 'dog.glb', fur: 10 });
  scene.add(ro.object, ro.lights, ro.shadow);         // her lights reach the ball too, the house and yard ignore them
  ro.shadow.traverse(o => { if (o.isMesh) { o.frustumCulled = false; Object.assign(o.material, { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }); } });
  const follow = new FollowCamera(cam3, physics, terrain); follow.snap(start[0], dog.pos.y, start[2], face);
  const bits = new Particles(scene, terrain), sound = new Sound([files['bark1.wav'], files['bark2.wav']]), input = new Input(el);
  const ball = new RedBall(scene, await loadModel(files['ball.glb']), physics, terrain, start[0] + Math.sin(face) * 3.1 + .9, start[2] + Math.cos(face) * 3.1);
  const ballShadow = blob(scene, .27, .27, .6);
  const title = new Title({ ro, terrain, camera: cam3, sound, stand: { x: start[0], z: start[2], face }, onPlay });
  const bones = new Bones(scene, terrain);
  const sun = new RealLight({ THREE, renderer, scene, camera: cam3, place, dog: ro, cover, world: json });      // sun, sky, shadows and the short night
  for (const o of [ball.mesh, ballShadow, bits.bits, bits.puffs, bones.group]) sun.add(o);           // anything added to the scene later needs this too, or it glows at night

  // ---------- size and sharpness
  let finder = null; const cap = Math.min(window.devicePixelRatio || 1, 2); let ratio = +params.get('ratio') || cap;
  function resize() {
    const w = innerWidth, h = innerHeight; $('brand').style.setProperty('--k', (h > w ? Math.min(1, w / 400) : clamp((h - 20) / 285, .5, 1.5)).toFixed(3));
    renderer.setPixelRatio(ratio); renderer.setSize(w, h, false);
    cam3.aspect = w / h; cam3.updateProjectionMatrix(); finder?.measure();
  }
  finder = new Finder($('finder'), () => [el.stick, el.sprint, el.jump, el.bark, el.ball, el.tricks, el.mute, el.sky, $('full'), $('score'), ...(document.body.classList.contains('bed') ? [el.dig] : []), ...(document.body.classList.contains('tricks') ? TRICKS.map(k => el[k]) : [])]);
  addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 250)); resize();
  // If the phone cannot keep up, thin her fur first, then the grass, then use simpler shadows, then draw slightly fewer pixels.
  let slow = 0, frames = 0, capped = 0, watching = true, fine = 1, fur = +(params.get('fur') ?? 10); if (fur < 10) ro.setFur(fur);
  function watchSpeed(dt) {
    if (!watching || params.has('ratio') || dt > .2) return;
    slow += dt; if (++frames < 90) return;
    const avg = slow / frames; slow = frames = 0;
    if (avg < 1 / 50) return;
    // A steady 30 that nothing changes is the phone saving battery, not struggling: put it all back.
    capped = Math.abs(avg * 30 - 1) < .025 ? capped + 1 : 0;
    if (capped > 3) { watching = false; fur = 10; ro.setFur(10); cover.setAmount(1); sun.setQuality(fine = 1); ratio = cap; resize(); return; }
    if (fur > 6) ro.setFur(fur -= 2); else if (cover.amount > .5) cover.setAmount(.5); else if (fine) sun.setQuality(fine = 0); else if (ratio > 1.5) { ratio -= .25; resize(); } else if (fur > 3) ro.setFur(--fur); else if (ratio > 1) { ratio = Math.max(1, ratio - .25); resize(); }
  }

  // ---------- one step of the game
  let spare = 0, last = performance.now(), rustleWait = 0, dustWait = 0, lean = 0, slope = 0, plant = 0, ask = null, askT = 0, barkAt = -9, again = 0, bored = 0, clock = 0;
  const at = new THREE.Vector3(), v = new THREE.Vector3();

  function react(events) {
    for (const e of events) {
      const p = dog.pos, s = dog.surface;
      if (e.type === 'jump') { sound.jump(s); bits.kick(s, p.x, p.y, p.z, -dog.vx * .2, -dog.vz * .2, 7, 1.8); bits.puff(s, p.x, p.y, p.z, 0, 0, 2, .25); }
      if (e.type === 'land') {
        sound.land(s, e.impact); follow.shake = clamp(e.impact / 8, 0, 1);
        bits.kick(s, p.x, p.y, p.z, dog.vx * .15, dog.vz * .15, Math.round(6 + e.impact * 2), 1 + e.impact * .22, 1.1); bits.puff(s, p.x, p.y, p.z, 0, 0, 5, .4);
      }
      if (e.type === 'bonk') { sound.bonk(); follow.shake = .7; }
    }
    events.length = 0;
  }
  function reactBall() {
    for (const e of ball.events) {
      if (e.type === 'bounce') { const d = Math.max(1, ball.pos.distanceTo(cam3.position)); sound.bounce(e.hit / Math.sqrt(d)); if (e.hit > 2.5) bits.kick(surfaceAt(ball.pos.x, ball.pos.z), ball.pos.x, ball.pos.y - .04, ball.pos.z, 0, 0, 4, .9, .4); }
      if (e.type === 'nudge' && !e.bump) { ro.nudge(); plant = .34; }
      if (e.type === 'knock') { sound.knock(e.speed); buzz(12); const b = ball.pos; bits.kick(surfaceAt(b.x, b.z), b.x, b.y - .06, b.z, dog.vx * .3, dog.vz * .3, 5, 1.2, .5); }
      if (e.type === 'kick') sound.kick();
      if (e.type === 'hop') { sound.rustle(1); bits.kick('leaf', ball.pos.x, ball.pos.y + .1, ball.pos.z, 0, 0, 8, 1.6, .8); }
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
    const playing = !title.active; clock += dt;
    if (input.take('mute')) document.body.classList.toggle('muted', sound.toggle());
    sun.running = playing;                    // the day waits behind the title, so play always starts in the afternoon
    if (playing) {
      if (input.take('sky')) { sun.skip(); sound.click(); }
      if (lx || ly) follow.look(lx, ly);
      if (input.take('bark')) bark();
      if (again && clock >= again) { again = 0; woof(); }
      if (input.take('ball')) { ball.press(dog, follow.yaw); bored = 0; }
      doTricks(dt); doDig(dt);
    } else { input.x = input.y = 0; for (const k of ['sky', 'jump', 'bark', 'ball', 'tricks', 'dig', ...TRICKS]) input[k] = false; }

    spare += dt;
    while (spare >= STEP) {
      spare -= STEP;
      // a nose push plants her paws for a moment, so they do not slide
      const slow = (plant -= STEP) > 0 ? .3 : 1;
      dog.update({ x: input.x * slow, y: input.y * slow, sprint: input.sprint && slow === 1, jump: input.take('jump'), camYaw: follow.yaw }, STEP);
      physics.step(); ball.update(dog, STEP); react(dog.events); reactBall();
    }
    const a = spare / STEP, q = dog.prev;
    at.set(lerp(q.x, dog.pos.x, a), lerp(q.y, dog.pos.y + dog.stepOffset, a), lerp(q.z, dog.pos.z, a));
    let heading = q.heading + wrap(dog.heading - q.heading) * a, speed = dog.speed, grounded = dog.grounded;
    if (!playing) { const s = title.update(dt); at.set(s.x, s.y, s.z); heading = s.heading; speed = s.speed; grounded = true; }

    // Ro herself. Her model faces the other way, hence the half turn. She leans into bends and tips with the slope.
    const fx = Math.sin(heading) * .28, fz = Math.cos(heading) * .28, floor = terrain.groundSmooth(at.x, at.z);
    const rise = grounded ? clamp((terrain.groundSmooth(at.x + fx, at.z + fz) - terrain.groundSmooth(at.x - fx, at.z - fz)) / .56, -.6, .6) : clamp(dog.vy * .05, -.2, .2);
    slope += (Math.atan(rise) - slope) * ease(10, dt); lean += (playing && grounded ? clamp(dog.yawRate * speed * .02, -.26, .26) : 0) * ease(9, dt) - lean * ease(9, dt);
    ro.object.position.copy(at); ro.object.rotation.set(slope, heading + Math.PI, lean);
    title.untilt();
    ro.update(dt, { speed, grounded, vy: dog.vy, groundY: floor, look: !playing || ro.pose ? cam3.position : ball.distance(dog) < 14 ? ball.mesh.position : null });
    if (!playing) title.tiltHead(dt);
    ro.object.updateMatrixWorld(true); groundTilt(ro.shadow, terrain, at.x, at.z, floor + .012);
    ball.draw(a);
    if (playing) follow.update(dog, at.x, at.y, at.z, heading, input.looking, dt); else title.look();
    cam3.updateMatrixWorld(); v.set(at.x, at.y + .42, at.z).applyMatrix4(cam3.matrixWorldInverse); leaves.clear.value.set(v.x, v.y, v.z, playing ? 1 : 0);
    cover.update(dt, cam3, at);

    const bone = bones.update(dog, dt, playing);
    if (bone) { const all = bones.found === bones.total; sound.bone(bones.found, all); buzz(20); bits.puff('stone', bone.p.x, bone.p.y + .25, bone.p.z, 0, 0, 5, .3); count(); if (all) cheer('All the bones!'); }

    const said = gate.update(dt, dog.pos);
    if (said && playing) { const near = 1 / Math.max(1, Math.hypot(at.x - gate.middle.x, at.z - gate.middle.z) * .4); if (said === 'open') sound.squeak(near); else sound.clank(near); }

    // paws on the ground: sound, and whatever they throw up
    if (playing) zoomies(dt);
    const run = playing ? smooth(3.4, 6.8, dog.speed) * (wild ? 1.8 : 1) : 0;        // zoomies throw up twice the mess
    for (const s of ro.steps) {
      const kind = surfaceAt(s.x, s.z); sound.paw(kind, Math.max(speed, 1.2), s.front);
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

    bits.update(dt, cam3); sound.update(dog, dt, playing ? sun.night : 0);
    const bp = ball.mesh.position; place2(ballShadow, bp.x, bp.z, 0, terrain, bp.y - .085, terrain.groundSmooth(bp.x, bp.z));
    sun.update(dt, at); document.body.classList.toggle('night', sun.night >= .5);
    ro.object.visible = ro.shadow.visible = !playing || follow.room > .5;
    if (playing) hud(dt);
  }

  // ---------- bark and tricks
  function woof() { barkAt = clock; bored = 0; ro.bark(); sound.bark(); }
  function bark() { if (clock - barkAt >= .33) woof(); else again = barkAt + .33; }      // a quick second tap barks twice
  const menu = open => { document.body.classList.toggle('tricks', open); finder.measure(); el.tricks.setAttribute('aria-expanded', open); };
  function doTricks(dt) {
    const steering = Math.hypot(input.x, input.y) > .12, open = document.body.classList.contains('tricks');
    if (input.take('tricks')) { menu(!open); sound.click(); } else if (open && (steering || !dog.grounded)) menu(false);
    for (const k of TRICKS) if (input.take(k)) { ask = k; askT = 1.5; menu(false); sound.click(); }
    // she finishes slowing down first, and steering again means never mind
    if (ask && ((askT -= dt) < 0 || steering)) ask = null;
    if (ask && dog.speed < .25 && dog.grounded) { ro.trick(ask); if (ask !== 'spin') follow.showOff(dog.heading); ask = null; bored = 0; }
    // left alone for a while, she sits down
    bored = steering || dog.speed > .1 || !dog.grounded || ro.busy ? 0 : bored + dt; if (bored > 6) { ro.trick('sit'); bored = 0; }
  }

  // Digging, in the garden beds only. The button shows up when her front paws are in one, and works while it is held.
  let digs = 0, digWait = 0, bed = false, bedFor = 0;
  function doDig(dt) {
    const s = Math.sin(dog.heading), c = Math.cos(dog.heading), p = dog.pos, x = p.x + s * .36, z = p.z + c * .36;
    const soil = dog.grounded && dog.speed < 3 && surfaceAt(x, z) === 'mulch' && !terrain.isSolid(x, z) && Math.abs(terrain.ground(x, z) - p.y) < .2;
    bedFor = soil === bed ? 0 : bedFor + dt; if (bedFor > (bed ? .25 : .1)) { bed = soil; bedFor = 0; document.body.classList.toggle('bed', bed); finder.measure(); }
    const on = soil && input.holding('dig', 'KeyF') && dog.speed < .25 && Math.hypot(input.x, input.y) < .12; input.dig = false;
    if (!on) { if (digs) ro.dig(false); digs = 0; return; }
    if (!digs) { if (ro.pose) ro.trick('up'); ask = null; digWait = .16; } ro.dig(true); digs += dt; bored = 0;
    if ((digWait -= dt) > 0) return;
    digWait = rand2(.11, .16); const y = terrain.groundSmooth(x, z), side = Math.random() < .5 ? .07 : -.07;
    sound.dig(); bits.kick('mulch', x + c * side, y, z - s * side, -s * 2.3, -c * 2.3, 7, 2.3, .5); if (Math.random() < .5) bits.puff('mulch', x, y, z, -s, -c, 1, .22);
  }

  // ---------- on-screen helpers
  const bump = (e, name) => { e.classList.remove(name); void e.offsetWidth; e.classList.add(name); };      // play a css animation again from the start
  const count = () => { $('bonecount').textContent = `${bones.found}/${bones.total}`; if (bones.found) bump($('bones'), 'bump'); };
  const cheer = text => { $('cheer').textContent = text; bump($('cheer'), 'show'); }; count();
  // Zoomies: sprinting fills the meter in about six seconds, standing about empties it slowly. Full means zoomies: five silly seconds.
  let zoom = 0, wild = 0, shown = -1;
  function zoomies(dt) {
    if (wild > 0) { wild = Math.max(0, wild - dt); zoom = wild / 5; if (!wild) document.body.classList.remove('zooming'); }
    else { zoom = clamp(zoom + (dog.speed > 5 ? dt / 6 : -dt / 14), 0, 1); if (zoom === 1) { wild = 5; document.body.classList.add('zooming'); cheer('Zoomies!'); sound.zoomies(); woof(); } }
    const w = Math.round(zoom * 100) / 100; if (w !== shown) { shown = w; $('zoom').firstChild.style.transform = `scaleX(${w})`; }
  }
  let word = '';
  function hud(dt) {
    const w = ball.action(dog); if (w !== word) { word = w; $('ballword').textContent = w; el.ball.classList.toggle('near', w === 'Push'); }
    finder.update(ball.mesh.position, ball.distance(dog), cam3, dt);
  }

  function onPlay() {
    cam3.clearViewOffset(); ro.trick('up'); follow.snap(start[0], dog.pos.y, start[2], face); input.clear(); bored = 0;
  }
  // Full screen. iPhone only allows it for a game opened from the Home Screen, so say how when that would work.
  const page = document.documentElement, canFull = document.fullscreenEnabled || document.webkitFullscreenEnabled, alone = navigator.standalone || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
  const isFull = () => document.fullscreenElement || document.webkitFullscreenElement;
  const fill = async () => { try { await (page.requestFullscreen ? page.requestFullscreen({ navigationUI: 'hide' }) : page.webkitRequestFullscreen()); await screen.orientation?.lock?.('landscape'); } catch { /* refused, play on as we are */ } };
  document.body.classList.toggle('canfull', !!canFull && !alone);
  document.body.classList.toggle('tip', !canFull && !alone && 'standalone' in navigator && window.top === window);
  $('full').addEventListener('click', () => isFull() ? (document.exitFullscreen || document.webkitExitFullscreen).call(document) : fill());
  $('tap').addEventListener('click', () => { sound.start(); if (canFull && !alone && matchMedia('(pointer: coarse)').matches) fill(); title.begin(); });
  $('title').addEventListener('click', () => { title.phase === 'intro' ? title.skip() : title.start(); });      // Press Start, or anywhere
  addEventListener('keydown', e => {
    if (e.repeat || !title.active || !/^(Enter|Space)$/.test(e.code)) return; e.preventDefault();
    if (title.phase === 'off') { if (document.body.classList.contains('ready')) { sound.start(); title.begin(); } } else if (title.phase === 'intro') title.skip(); else title.start();
  });
  // iPhone can silence sound after a call or a lock screen, any touch brings it back
  addEventListener('pointerup', () => sound.ctx && !sound.awake && sound.start());
  document.addEventListener('visibilitychange', () => { last = performance.now(); sound.sleep(document.hidden); });

  progress('build', .9, 'Waking Ro'); await breathe();
  advance(STEP); await renderer.compileAsync(scene, cam3); renderer.render(scene, cam3);
  progress('build', 1, 'Ready'); document.body.classList.replace('loading', 'ready');
  last = performance.now(); requestAnimationFrame(frame);
  window.game = { sun, bones, get zoom() { return zoom; }, get wild() { return wild; }, get fine() { return fine; }, cover, gate, finder, leaves, leafy: physics.leaves, dog, ro, title, ball, input, follow, terrain, get fur() { return fur; }, sound, renderer, advance, scene, camera: cam3, get ratio() { return ratio; }, set ratio(r) { ratio = r; resize(); } };   // for tests
}

const rand2 = (a, b) => a + Math.random() * (b - a);
const buzz = ms => { try { navigator.vibrate?.(ms); } catch { /* not on iPhone */ } };

// soft patch under the ball so it sits on the ground
function blob(scene, w, l, dark) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(10,14,6,1)'); r.addColorStop(.4, 'rgba(10,14,6,.7)'); r.addColorStop(1, 'rgba(10,14,6,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: dark, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  m.userData.dark = dark; m.renderOrder = 2; m.frustumCulled = false; scene.add(m); return m;
}
const n1 = new THREE.Vector3(), q1 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
// lay something flat along the ground
function groundTilt(o, t, x, z, y) {
  const e = .3, dx = clamp((t.groundSmooth(x + e, z) - t.groundSmooth(x - e, z)) / (2 * e), -.6, .6), dz = clamp((t.groundSmooth(x, z + e) - t.groundSmooth(x, z - e)) / (2 * e), -.6, .6);
  o.quaternion.setFromUnitVectors(UP, n1.set(-dx, 1, -dz).normalize()); o.position.y = y;
}
function place2(m, x, z, turn, t, y, ground) {
  const e = .2, dx = clamp((t.groundSmooth(x + e, z) - t.groundSmooth(x - e, z)) / (2 * e), -.9, .9), dz = clamp((t.groundSmooth(x, z + e) - t.groundSmooth(x, z - e)) / (2 * e), -.9, .9);
  const up = Math.max(0, y - ground), k = 1 + up * .35;
  m.position.set(x, ground + .02, z); m.quaternion.setFromUnitVectors(UP, n1.set(-dx, 1, -dz).normalize()).multiply(q1.setFromAxisAngle(UP, turn));
  m.scale.set(k, 1, k); m.material.opacity = m.userData.dark * clamp(1 - up * .55, .15, 1);
}

boot().catch(e => { console.error(e); $('loadtext').textContent = 'The yard did not load. Check your connection and reload the page.'; });
