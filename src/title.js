// Everything before play: "Tap to start", the switched-on intro, and the menu. Ro is the real dog in the real yard.
import * as THREE from '../vendor/three/three.module.js';
import { clamp, ease, lerp, smooth, wrap } from './util.js';

const WALK_IN = 3.1, ARRIVE = 2.45;      // meters she trots, and when she gets there
const NOD = new THREE.Vector3(0, 0, 1), q = new THREE.Quaternion();

export class Title {
  // stand: { x, z, face } where play starts. The camera looks past Ro at the house.
  constructor({ ro, terrain, camera, sound, stand, onPlay }) {
    Object.assign(this, { ro, terrain, camera, sound, onPlay });
    this.phase = 'off'; this.t = 0; this.time = 0; this.cue = 0;
    this.x = stand.x; this.z = stand.z; this.view = stand.face;                 // direction the camera looks
    this.pose = wrap(stand.face + Math.PI + .62);                               // she ends up facing us, turned a little
    this.aim = new THREE.Vector3(); this.eye = new THREE.Vector3(); this.tilt = 0; this.rest = new THREE.Quaternion();
    // [seconds, what happens]
    this.cues = [
      [.10, () => this.mark('l1')], [.44, () => sound.chime(0)],
      [.50, () => this.mark('l2')], [.84, () => sound.chime(1)],
      [1.15, () => { this.mark('l3'); sound.chime(2); }],
      [1.55, () => { this.mark('open'); sound.lid(); }],
      [ARRIVE + .08, () => ro.trick('sit')],
      [3.75, () => { ro.bark(); sound.bark(); }],
      [4.35, () => this.menu()],
    ];
  }
  mark(...c) { document.body.classList.add(...c); }
  get active() { return this.phase !== 'play'; }

  // The first tap. Sound is allowed from here on.
  begin() { if (this.phase !== 'off') return; this.phase = 'intro'; this.t = 0; this.cue = 0; document.body.classList.remove('ready'); this.mark('intro'); }
  skip() { if (this.phase === 'intro' && this.t > .25) this.menu(); }
  menu() {
    if (this.phase !== 'intro') return;
    this.phase = 'menu'; this.t = 0; this.sat = this.cue >= 7; document.body.classList.remove('intro'); this.mark('l1', 'l2', 'l3', 'open', 'menu'); this.sound.tune();
  }
  // Press Start: the lid shuts, the camera moves behind her, and it opens on the game.
  start() {
    if (this.phase !== 'menu' || this.t < .4) return;
    this.phase = 'leaving'; this.t = 0; this.sound.pressStart(); this.sound.endTune(); this.mark('leaving'); document.body.classList.remove('open');
  }

  // Where Ro is: { x, y, z, heading, speed }.
  update(dt) {
    this.time += dt; this.t += dt; const T = this.terrain;
    if (this.phase === 'intro') while (this.phase === 'intro' && this.cue < this.cues.length && this.t >= this.cues[this.cue][0]) this.cues[this.cue++][1]();
    if (this.phase === 'leaving' && this.t > .42) { this.phase = 'play'; document.body.classList.remove('leaving', 'menu', 'l1', 'l2', 'l3'); this.mark('playing', 'open'); this.onPlay(); }
    if (this.phase === 'menu') {       // now and then she sits, then stands about again
      const k = (this.time * .05) % 1, sit = this.sat ? this.t < 5 || k > .55 : k > .55;
      if (sit !== (this.ro.pose === 'sit')) this.ro.trick(sit ? 'sit' : 'up');
    }
    // she comes in from the right side of the picture, slowing as she arrives
    const u = this.phase === 'intro' ? clamp(this.t / ARRIVE, 0, 1) : 1, left = this.phase === 'off' ? 0 : WALK_IN * (1 - u) * (1.55 - .55 * u) ;
    const vx = -Math.cos(this.view), vz = Math.sin(this.view), bx = Math.sin(this.view) * .16, bz = Math.cos(this.view) * .16;   // to the right on screen, and a little away
    const x = this.x + (vx + bx) * left, z = this.z + (vz + bz) * left;
    const speed = u < 1 && this.phase === 'intro' ? WALK_IN / ARRIVE * (2.1 - 1.1 * u) : 0, along = Math.atan2(-(vx + bx), -(vz + bz));
    const heading = wrap(along + wrap(this.pose - along) * smooth(.68, 1, u));
    return { x, y: T.groundSmooth(x, z), z, heading, speed };
  }

  // After her moves are blended: tip her head to one side, as dogs do.
  tiltHead(dt) {
    const want = this.phase === 'intro' && this.t > 3.05 && this.t < 3.68 ? .5 : 0;
    this.tilt += (want - this.tilt) * ease(13, dt); this.rest.copy(this.ro.head.quaternion);
    if (this.tilt > .002) this.ro.head.quaternion.premultiply(q.setFromAxisAngle(NOD, this.tilt));
  }
  untilt() { if (this.tilt > .002) this.ro.head.quaternion.copy(this.rest); }

  // A slow drift from side to side, always with her in front of the house.
  look() {
    if (this.phase === 'play') return;
    const tall = innerHeight > innerWidth, cam = this.camera, s = this.time;
    const yaw = this.view + Math.sin(s * .16) * .30, far = (tall ? 3.2 : 2.15) + Math.sin(s * .11) * .18;
    this.eye.set(this.x - Math.sin(yaw) * far, 0, this.z - Math.cos(yaw) * far);
    this.eye.y = Math.max(this.terrain.groundSmooth(this.x, this.z) + .62 + Math.sin(s * .13) * .1, this.terrain.ground(this.eye.x, this.eye.z) + .3);
    this.aim.set(this.x, this.terrain.groundSmooth(this.x, this.z) + .47, this.z);
    cam.position.copy(this.eye); cam.lookAt(this.aim);
    if (cam.fov !== 46) cam.fov = 46;
    // slide the picture so she stands beside the logo (or under it, upright)
    const W = innerWidth, H = innerHeight; cam.setViewOffset(W, H, tall ? 0 : -W * .235, tall ? -H * .17 : -H * .03, W, H);
  }
}
