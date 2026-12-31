// Loads dog.glb, grows her fur and blends her moves.
//
//   import * as THREE from 'three';
//   import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
//   import {loadDog} from './dog.js';
//   const dog = await loadDog({THREE, GLTFLoader, url: './dog.glb'});
//   scene.add(dog.object, dog.lights, dog.shadow);   // the lights only touch her: the house is unlit
//   dog.object.position.set(x, groundY, z);     // origin is on the ground, between her paws
//   dog.object.rotation.y = heading;            // 0 faces -z
//   dog.update(dt, {speed, grounded, vy, groundY});  // every frame: m/s over the ground, on the ground?, up speed,
//                                                    // height of the ground under her (for the shadow while she jumps)
//   dog.bark(); dog.sit(true); dog.nudge(); dog.dig(true);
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
  object.name = 'dog'; object.add(root);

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
  for (const n of ['idle', 'walk', 'trot', 'sprint', 'jump', 'sit', 'sit_idle', 'nudge', 'dig']) { act[n] = mixer.clipAction(clips[n]); act[n].play(); act[n].setEffectiveWeight(0); }
  for (const n of ['wag', 'bark', 'pant']) { act[n] = add(n); act[n].play(); act[n].setEffectiveWeight(0); }
  for (const n of ['walk', 'trot', 'sprint', 'jump', 'sit', 'bark', 'nudge']) act[n].paused = true;   // these are set by hand below

  const GAIT = [['idle', 0], ['walk', 1.1], ['trot', 2.3], ['sprint', 7]], len = n => clips[n].duration;
  const w = {}; let speed = 0, phase = 0, air = 0, v0 = 4, jt = 0, landing = 0, sitT = 0, sitting = false, barkT = 9, nudgeT = 9, digging = 0, digOn = false, tired = 0, wag = 1;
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
    bark() { barkT = 0; }, nudge() { nudgeT = 0; }, sit(on = !sitting) { sitting = on; }, dig(on = true) { digOn = on; },
    get sitting() { return sitting; },
    setFur(n) { shells.forEach((s, i) => s.visible = (i % fur) < n); },   // fewer layers = faster
    update(dt, s = {}) {
      dt = Math.min(dt, .1); const target = Math.abs(s.speed || 0), grounded = s.grounded !== false, vy = s.vy || 0;
      speed = go(speed, target, dt * 12); if (target > .3) { sitting = false; digOn = false; }
      // which steps to mix for this speed, kept in time with each other
      for (const [n] of GAIT) w[n] = 0;
      let i = 0; while (i < GAIT.length - 2 && speed > GAIT[i + 1][1]) i++;
      const [a, sa] = GAIT[i], [b, sb] = GAIT[i + 1], f = Math.min(1, Math.max(0, (speed - sa) / (sb - sa))); w[a] = 1 - f; w[b] = f;
      const hz = a == 'idle' ? .75 / len('walk') + .25 / len('walk') * f : (1 - f) / len(a) + f / len(b);
      phase = (phase + dt * hz * (speed > 7 ? speed / 7 : 1)) % 1; for (const n of ['walk', 'trot', 'sprint']) act[n].time = phase * len(n);
      // in the air the jump follows her up and down speed, then plays the landing
      if (!grounded) { if (air < .02) { v0 = Math.max(2.5, vy); jt = vy > .5 ? .26 : .48; } jt = go(jt, vy > 0 ? .28 + .22 * (1 - Math.min(1, vy / v0)) : .5 + .18 * Math.min(1, -vy / v0), dt * 18); air = go(air, 1, dt * 14); landing = .2; }
      else if (landing > 0) { landing -= dt; jt = 1 - .24 * Math.max(0, landing) / .2; air = go(air, speed > 1 ? .35 : .9, dt * 10); } else air = go(air, 0, dt * 14);
      act.jump.time = jt * len('jump');
      sitT = Math.min(1, Math.max(0, sitT + (sitting ? dt : -dt * 1.5) / len('sit'))); act.sit.time = sitT * len('sit') * .999;
      nudgeT += dt; barkT += dt; digging = go(digging, digOn ? 1 : 0, dt * 9);
      const nu = nudgeT < len('nudge') ? Math.min(1, nudgeT / .08, (len('nudge') - nudgeT) / .12) : 0; act.nudge.time = Math.min(nudgeT, len('nudge') * .999);
      const st = Math.min(1, sitT * 12), si = act.sit_idle.getEffectiveWeight(), full = go(si, sitT >= 1 ? 1 : 0, dt * 8);
      const over = (1 - air) * (1 - st) * (1 - digging) * (1 - nu);
      for (const [n] of GAIT) set(n, w[n] * over);
      set('jump', air); set('sit_idle', full); set('sit', (1 - air) * st * (1 - full)); set('dig', (1 - air) * (1 - st) * digging); set('nudge', (1 - air) * (1 - st) * (1 - digging) * nu);
      // extras on top: tail, bark, panting after a run
      tired = Math.min(1, Math.max(0, tired + (speed > 5 ? dt / 3 : -dt / 9))); wag = go(wag, speed > 5 ? .12 : speed > .5 ? .6 : 1, dt * 5);
      set('wag', wag); act.wag.timeScale = sitting ? .75 : 1; set('pant', Math.min(1, tired * 2) * (1 - w.sprint) * (1 - .7 * w.trot) * (barkT < .4 ? 0 : 1));
      set('bark', barkT < len('bark') ? 1 : 0); act.bark.time = Math.min(barkT, len('bark') * .999);
      mixer.update(dt);
      const gy = s.groundY ?? object.position.y; shadow.position.set(object.position.x, gy, object.position.z); blob.rotation.y = object.rotation.y;
      blob.material.opacity = Math.max(.15, .8 - (object.position.y - gy) * 1.5);
      if (dog.sun) { dog.sun.target.position.copy(object.position); dog.sun.target.position.y += .35; dog.sun.position.copy(dog.sun.target.position).add(dog.sun.userData.dir); }
    },
  };
  dog.lights.add(new THREE.HemisphereLight(0xf1f5ff, 0x9aa07c, .60));
  const sun = dog.sun = new THREE.DirectionalLight(0xfff0d8, .52); sun.userData.dir = new THREE.Vector3(-1.2, 3.2, 1.8);
  if (+THREE.REVISION >= 155) dog.lights.children[0].intensity *= Math.PI, sun.intensity *= Math.PI;   // newer three.js counts light differently
  sun.castShadow = shadows; sun.shadow.mapSize.set(1024, 1024); sun.shadow.radius = 5; sun.shadow.bias = -.0008; sun.shadow.normalBias = .01;
  Object.assign(sun.shadow.camera, {left: -.9, right: .9, top: .9, bottom: -.9, near: .1, far: 8}); dog.lights.add(sun, sun.target);
  dog.update(0); return dog;
}
