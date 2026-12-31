// Loads dog.glb, grows her fur and blends her moves.
//
//   import * as THREE from 'three';
//   import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
//   import {loadDog} from './real_dog.js';
//   const dog = await loadDog({THREE, GLTFLoader, url: './dog.glb'});
//   scene.add(dog.object, dog.lights, dog.shadow);   // the lights only touch her: the house is unlit
//   dog.object.position.set(x, groundY, z);     // origin is on the ground, between her paws
//   dog.object.rotation.y = heading;            // 0 faces -z, so add Math.PI if your heading 0 faces +z
//   dog.update(dt, {speed, grounded, vy, groundY});  // every frame: m/s over the ground, on the ground?, up speed,
//                                                    // height of the ground under her (for the shadow while she jumps)
//   dog.bark(); dog.nudge(); dog.dig(true);
//   dog.trick('sit' | 'lie' | 'paw' | 'spin');       // she holds sit and lie until she moves, or call dog.trick('up')
//   for (const s of dog.steps) ...                   // paws that landed this frame: {x, y, z, front}
//   dog.setLight(k);                                 // 1 in the sun, about .7 in the shade
//
// Extras for update(): look: a Vector3 she turns her head to (or null). Tilt her on slopes with dog.object.rotation.x.
//
// She is true size in meters: about 0.6 at the shoulder, 0.76 to the top of her head.

const FUR_VERT_HEAD = `#include <common>
attribute float _furlen; attribute vec3 _furdir; uniform float uT; varying float vF; varying vec2 vU; varying vec3 vVw; varying vec3 vNw;`;
const FUR_VERT = `vec3 transformed = position + (normal*(uT*.62) + _furdir*(uT*uT*.85 + uT*.25))*_furlen;
vF=_furlen; vU=uv; vNw=normalize(transformedNormal);`;
const FUR_FRAG_HEAD = `#include <common>
uniform float uT, uC; uniform sampler2D uN; varying float vF; varying vec2 vU; varying vec3 vVw; varying vec3 vNw;`;
const FUR_FRAG = `#include <map_fragment>
vec4 nz=texture2D(uN,vU*uC), n2=texture2D(uN,vU*uC*.21+.37), n3=texture2D(uN,vU*uC*.045+.11);
if(uT>0.){ if(vF<.0004) discard; if(nz.r*.62+n2.g*.38 < .24+.60*pow(uT,1.15)) discard; }
if(vF>=.0004) diffuseColor.rgb*=mix(.80,1.16,uT)*(.88+.24*nz.b)*(.93+.14*n3.b);
diffuseColor.rgb*=1.+.16*uT*pow(1.-abs(dot(normalize(vNw),normalize(vVw))),3.);`;

export async function loadDog({THREE, GLTFLoader, url = './dog.glb', fur = 10, shadows = true}) {
  const gltf = await new GLTFLoader().loadAsync(url), object = new THREE.Group(), root = gltf.scene;
  object.name = 'dog'; object.rotation.order = 'YXZ'; object.add(root);

  // fur: the same skin drawn a few times, each a little further out and a little sparser
  const N = 512, px = new Uint8Array(N * N * 4); let seed = 9;
  for (let i = 0; i < px.length; i++) px[i] = 255 * ((seed = seed * 16807 % 2147483647) / 2147483647);
  const noise = new THREE.DataTexture(px, N, N); noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
  noise.magFilter = THREE.LinearFilter; noise.minFilter = THREE.LinearMipmapLinearFilter; noise.generateMipmaps = true; noise.needsUpdate = true;
  const furMat = (map, t, cells) => {
    const m = new THREE.MeshLambertMaterial({map});
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, {uT: {value: t}, uN: {value: noise}, uC: {value: cells / N}});
      s.vertexShader = s.vertexShader.replace('#include <common>', FUR_VERT_HEAD).replace('#include <begin_vertex>', FUR_VERT)
        .replace('#include <project_vertex>', '#include <project_vertex>\nvVw=-mvPosition.xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', FUR_FRAG_HEAD).replace('#include <map_fragment>', FUR_FRAG);
    };
    m.customProgramCacheKey = () => 'dog-fur'; return m;
  };
  const shells = [], skins = []; root.traverse(o => { if (o.isMesh) skins.push(o); });
  for (const o of skins) {
    o.frustumCulled = false; o.castShadow = shadows && !/shine|whisk/.test(o.name); o.receiveShadow = shadows && !/eye|shine|whisk/.test(o.name);
    if (!o.name.startsWith('fur_')) continue;
    const map = o.material.map, cells = o.name == 'fur_body' ? 1150 : 1500; map.anisotropy = 4; o.material = furMat(map, 0, cells);
    for (let i = 1; i <= fur; i++) {
      const s = new THREE.SkinnedMesh(o.geometry, furMat(map, i / fur, cells));
      s.bind(o.skeleton, o.bindMatrix); s.frustumCulled = false; s.receiveShadow = shadows; s.renderOrder = i; o.parent.add(s); shells.push(s);
    }
  }

  const mixer = new THREE.AnimationMixer(root), clips = {}, act = {};
  for (const c of gltf.animations) clips[c.name] = c;
  const add = n => { const a = mixer.clipAction(THREE.AnimationUtils.makeClipAdditive(clips[n].clone(), 0, clips.rest)); a.blendMode = THREE.AdditiveAnimationBlendMode; return a; };
  for (const n of ['idle', 'walk', 'trot', 'sprint', 'jump', 'sit', 'sit_idle', 'lie', 'lie_idle', 'paw', 'nudge', 'dig']) { act[n] = mixer.clipAction(clips[n]); act[n].play(); act[n].setEffectiveWeight(0); }
  for (const n of ['wag', 'bark', 'pant']) { act[n] = add(n); act[n].play(); act[n].setEffectiveWeight(0); }
  for (const n of ['walk', 'trot', 'sprint', 'jump', 'sit', 'lie', 'paw', 'bark', 'nudge']) act[n].paused = true;   // these are set by hand below

  const GAIT = [['idle', 0], ['walk', 1.1], ['trot', 2.3], ['sprint', 7]], len = n => clips[n].duration;
  const w = {}; let speed = 0, phase = 0, air = 0, v0 = 4, jt = 0, landing = 0, pose = null, pawT = 9, pawAsk = false, spinT = 9, barkT = 9, nudgeT = 9, digging = 0, digOn = false, tired = 0, wag = 1, lookYaw = 0, lookPitch = 0;
  const post = {sit: {t: 0, w: 0, idle: 0}, lie: {t: 0, w: 0, idle: 0}}, SPIN = 1.2, bones = {}; for (const n of ['spine', 'chest', 'neck', 'head', 'hips']) bones[n] = root.getObjectByName(n);
  // when each paw lands in a stride, to play footsteps
  const LAND = {walk: [['back_paw_L', 0], ['front_paw_L', .25], ['back_paw_R', .5], ['front_paw_R', .75]], trot: [['back_paw_L', 0], ['front_paw_R', .02], ['back_paw_R', .5], ['front_paw_L', .52]], sprint: [['back_paw_L', 0], ['back_paw_R', .08], ['front_paw_R', .44], ['front_paw_L', .53]]};
  const q1 = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0), v1 = new THREE.Vector3(), turn = (b, a, ax = Y) => bones[b].quaternion.premultiply(q1.setFromAxisAngle(ax, a));
  const go = (x, to, k) => x + (to - x) * Math.min(1, k), set = (n, v) => act[n].setEffectiveWeight(v);

  // a soft dark patch under her plus her real shadow, because the lawn itself cannot catch one
  const shadow = new THREE.Group(), cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const cx = cv.getContext('2d'), gr = cx.createRadialGradient(64, 64, 4, 64, 64, 63); gr.addColorStop(0, 'rgba(0,0,0,.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); cx.fillStyle = gr; cx.fillRect(0, 0, 128, 128);
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(.55, 1.15), new THREE.MeshBasicMaterial({map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false}));
  const cast = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShadowMaterial({opacity: .3, depthWrite: false})); cast.receiveShadow = true;
  blob.rotation.order = 'YXZ'; blob.rotation.x = cast.rotation.x = -Math.PI / 2; cast.position.y = .010; blob.position.y = .014; shadow.add(blob); if (shadows) shadow.add(cast);

  const dog = {
    shadow,
    object, mixer, clips, actions: act, shells,
    mouth: root.getObjectByName('mouth_hold'), head: root.getObjectByName('head'),
    lights: new THREE.Group(), sun: null,
    bark() { barkT = 0; }, nudge() { nudgeT = 0; }, sit(on = pose != 'sit') { pose = on ? 'sit' : null; pawAsk = false; },
    trick(n) { if (n == 'sit' || n == 'lie') { pose = n; pawAsk = false; } else if (n == 'paw') { pose = 'sit'; pawAsk = true; } else if (n == 'spin') { pose = null; if (spinT > SPIN) spinT = 0; } else { pose = null; pawAsk = false; } },
    steps: [], setLight(k) { dog.lights.children[0].intensity = hemi0 * (.35 + .65 * k); sun.intensity = sun0 * k; }, dig(on = true) { digOn = on; },
    get pose() { return pose; }, get busy() { return !!pose || spinT < SPIN || pawT < len('paw'); },
    setFur(n) { shells.forEach((s, i) => s.visible = (i % fur) < n); },   // fewer layers = faster
    update(dt, s = {}) {
      dt = Math.min(dt, .1); const target = Math.abs(s.speed || 0), grounded = s.grounded !== false, vy = s.vy || 0;
      speed = go(speed, target, dt * 12); if (target > .3 || !grounded) { pose = null; digOn = pawAsk = false; if (spinT < SPIN) spinT = 9; }
      const spinning = spinT < SPIN; spinT += dt; if (spinning) speed = 1.7;
      // which steps to mix for this speed, kept in time with each other
      for (const [n] of GAIT) w[n] = 0;
      let i = 0; while (i < GAIT.length - 2 && speed > GAIT[i + 1][1]) i++;
      const [a, sa] = GAIT[i], [b, sb] = GAIT[i + 1], f = Math.min(1, Math.max(0, (speed - sa) / (sb - sa))); w[a] = 1 - f; w[b] = f;
      const hz = a == 'idle' ? .75 / len('walk') + .25 / len('walk') * f : (1 - f) / len(a) + f / len(b);
      const was = phase; phase = (phase + dt * hz * (speed > 7 ? speed / 7 : 1)) % 1; for (const n of ['walk', 'trot', 'sprint']) act[n].time = phase * len(n);
      // in the air the jump follows her up and down speed, then plays the landing
      if (!grounded) { if (air < .02) { v0 = Math.max(2.5, vy); jt = vy > .5 ? .26 : .48; } jt = go(jt, vy > 0 ? .28 + .22 * (1 - Math.min(1, vy / v0)) : .5 + .18 * Math.min(1, -vy / v0), dt * 18); air = go(air, 1, dt * 14); landing = .2; }
      else if (landing > 0) { landing -= dt; jt = 1 - .24 * Math.max(0, landing) / .2; air = go(air, speed > 1 ? .35 : .9, dt * 10); } else air = go(air, 0, dt * 14);
      act.jump.time = jt * len('jump');
      for (const k of ['sit', 'lie']) {
        const p = post[k], o = post[k == 'sit' ? 'lie' : 'sit'];
        if (pose == k) { if (p.w < .01 && o.w > .5) p.t = k == 'lie' ? .45 : 1; p.t = Math.min(1, p.t + dt / len(k)); p.w = Math.min(1, p.w + dt / (o.w > .01 ? .35 : .1)); }
        else if (pose) { if (o.w >= 1) p.w = p.t = 0; }
        else { p.t = Math.max(0, p.t - dt * (target > .3 ? 2.6 : 1.4) / len(k)); if (p.t <= 0) p.w = Math.max(0, p.w - dt / .1); }
        p.idle = go(p.idle, p.t >= 1 ? 1 : 0, dt * 8); act[k].time = p.t * len(k) * .999;
      }
      if (pawAsk && post.sit.t >= 1 && post.sit.w >= 1) { pawAsk = false; pawT = 0; }
      if (pose != 'sit') pawT = 9; pawT += dt; const pl = len('paw'), pw = pawT < pl ? Math.min(1, pawT / .15, (pl - pawT) / .15) : 0; act.paw.time = Math.min(pawT, pl * .999);
      const down = pose == 'sit' ? post.lie.w * (1 - post.sit.w) : post.lie.w, sat = post.sit.w * (1 - down), st = Math.min(1, down + sat);
      nudgeT += dt; barkT += dt; digging = go(digging, digOn ? 1 : 0, dt * 9);
      const nu = nudgeT < len('nudge') ? Math.min(1, nudgeT / .08, (len('nudge') - nudgeT) / .12) : 0; act.nudge.time = Math.min(nudgeT, len('nudge') * .999);
      const over = (1 - air) * (1 - st) * (1 - digging) * (1 - nu);
      for (const [n] of GAIT) set(n, w[n] * over);
      set('jump', air); set('sit', (1 - air) * sat * (1 - post.sit.idle)); set('sit_idle', (1 - air) * sat * post.sit.idle * (1 - pw)); set('paw', (1 - air) * sat * post.sit.idle * pw);
      set('lie', (1 - air) * down * (1 - post.lie.idle)); set('lie_idle', (1 - air) * down * post.lie.idle); set('dig', (1 - air) * (1 - st) * digging); set('nudge', (1 - air) * (1 - st) * (1 - digging) * nu);
      // extras on top: tail, bark, panting after a run
      tired = Math.min(1, Math.max(0, tired + (speed > 5 ? dt / 3 : -dt / 9))); wag = go(wag, speed > 5 ? .12 : speed > .5 ? .6 : 1, dt * 5);
      set('wag', wag); act.wag.timeScale = pose ? .75 : spinning ? 1.4 : 1; set('pant', Math.min(1, tired * 2) * (1 - w.sprint) * (1 - .7 * w.trot) * (barkT < .4 ? 0 : 1));
      set('bark', barkT < len('bark') ? 1 : 0); act.bark.time = Math.min(barkT, len('bark') * .999);
      mixer.update(dt);
      // chasing her tail: once around a small circle, bent into the turn
      if (spinning) { const u = Math.min(1, spinT / SPIN), a = 2 * Math.PI * (u * u * (3 - 2 * u)), k = Math.sin(Math.PI * u); root.rotation.y = a; root.position.set(.27 * (Math.cos(a) - 1), 0, -.27 * Math.sin(a)); turn('spine', .24 * k); turn('chest', .26 * k); turn('neck', .42 * k); turn('head', .36 * k); }
      else { root.rotation.y = 0; root.position.set(0, 0, 0); }
      // look at something, as far as a neck goes
      let ly = 0, lp = 0;
      if (s.look && !spinning && speed < 4.5 && nu < .05 && digging < .1) { object.worldToLocal(v1.copy(s.look)); v1.y -= .65; v1.z += .35; const a = Math.atan2(-v1.x, -v1.z), d = Math.hypot(v1.x, v1.z); if (Math.abs(a) < 2.1) { ly = Math.max(-1.15, Math.min(1.15, a)); lp = Math.max(-.75, Math.min(.35, Math.atan2(v1.y, d))); } }
      lookYaw = go(lookYaw, ly, dt * 5); lookPitch = go(lookPitch, lp, dt * 5); if (Math.abs(lookYaw) + Math.abs(lookPitch) > .002) { turn('neck', lookYaw * .45); turn('head', lookYaw * .5); turn('neck', lookPitch * .45, X); turn('head', lookPitch * .45, X); }
      dog.steps.length = 0;
      if (grounded && over > .4 && speed > .25) { const g = w.sprint > .5 ? 'sprint' : w.trot > .5 ? 'trot' : 'walk'; for (const [n, p] of LAND[g]) if ((was <= p && phase > p) || (phase < was && (p > was || p < phase))) { root.getObjectByName(n).getWorldPosition(v1); dog.steps.push({x: v1.x, y: v1.y, z: v1.z, front: n[0] == 'f'}); } }
      const gy = s.groundY ?? object.position.y; v1.copy(root.position).applyAxisAngle(Y, object.rotation.y); shadow.position.set(object.position.x + v1.x, gy, object.position.z + v1.z); blob.rotation.y = object.rotation.y + root.rotation.y;
      blob.material.opacity = Math.max(.15, .8 - (object.position.y - gy) * 1.5);
      if (dog.sun) { dog.sun.target.position.copy(object.position); dog.sun.target.position.y += .35; dog.sun.position.copy(dog.sun.target.position).add(dog.sun.userData.dir); }
    },
  };
  dog.lights.add(new THREE.HemisphereLight(0xf1f5ff, 0x9aa07c, .60));
  const sun = dog.sun = new THREE.DirectionalLight(0xfff0d8, .52); sun.userData.dir = new THREE.Vector3(-1.2, 3.2, 1.8);
  if (+THREE.REVISION >= 155) dog.lights.children[0].intensity *= Math.PI, sun.intensity *= Math.PI;   // newer three.js counts light differently
  const hemi0 = dog.lights.children[0].intensity, sun0 = sun.intensity;
  sun.castShadow = shadows; sun.shadow.mapSize.set(1024, 1024); sun.shadow.radius = 5; sun.shadow.bias = -.0008; sun.shadow.normalBias = .01;
  Object.assign(sun.shadow.camera, {left: -.9, right: .9, top: .9, bottom: -.9, near: .1, far: 8}); dog.lights.add(sun, sun.target);
  dog.update(0); return dog;
}
