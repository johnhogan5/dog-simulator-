// The side gate. It swings open by itself when Ro gets close, always away from her, and shuts behind her.
// The way through is already open in world.json, so the door never blocks her or the camera.
//
//   import { Gate } from './gate.js';
//   const gate = new Gate(place);                 // place: the scene loaded from house_and_yard.glb
//   const said = gate.update(dt, dog.pos);        // every frame. pos: { x, y, z } in meters
//   if (said === 'open') ... if (said === 'shut') ...   // good moments for a squeak and a clank
//
// No other library is needed. gate.open goes from -1 to 1: 0 is shut, 1 is open into the yard, -1 is open toward the driveway.

const WIDE = 1.57;        // how far it swings, in radians: a quarter turn
const NEAR = 1.7, SOON = 0.42, FAR = 2.6, WAIT = 0.7;

export class Gate {
  constructor(place, name = 'gate') {
    this.part = place.getObjectByName(name);
    if (!this.part) throw new Error('no part called ' + name + ' in the model');
    this.part.matrixAutoUpdate = true;          // the game holds the rest of the place still to save work, but the door has to move
    const box = this.part.geometry; box.computeBoundingBox();
    const h = this.part.position; this.length = -box.boundingBox.min.z;
    this.hinge = { x: h.x, y: h.y, z: h.z }; this.middle = { x: h.x, z: h.z - this.length / 2 };
    this.angle = 0; this.speed = 0; this.side = 0; this.away = 0; this.last = null; this.shut = true;
  }

  get open() { return this.angle / WIDE; }

  update(dt, pos) {
    dt = Math.min(dt, 0.1); if (!(dt > 0)) return null;
    let said = null;
    const m = this.middle, l = this.last || pos, vx = (pos.x - l.x) / dt, vz = (pos.z - l.z) / dt;
    this.last = { x: pos.x, z: pos.z };
    const fast = Math.hypot(vx, vz) < 12, sx = fast ? vx * SOON : 0, sz = fast ? vz * SOON : 0;      // a jump on the map is not running
    const dx = pos.x - m.x, dz = pos.z - m.z, level = Math.abs(pos.y - this.hinge.y) < 1.3;
    const now = Math.hypot(dx, dz), next = Math.hypot(dx + sx, dz + sz), crosses = dx * (dx + sx) < 0 && Math.abs(dz + sz * (-dx / (sx || 1))) < this.length / 2 + 0.35;
    if (level && (now < NEAR || next < NEAR * 0.8 || crosses)) {
      if (!this.side) { this.side = dx >= 0 ? 1 : -1; said = 'open'; this.shut = false; }
      this.away = 0;
    } else if (this.side && (now > FAR || !level)) {
      this.away += dt; if (this.away > WAIT) this.side = 0;
    }
    // a light spring: quick to open, a small bounce when it shuts
    const goal = this.side * WIDE, k = this.side ? 170 : 60, c = this.side ? 21 : 9;
    for (let left = dt; left > 1e-6; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120); this.speed += ((goal - this.angle) * k - this.speed * c) * h; this.angle += this.speed * h;
    }
    if (!this.side && !this.shut && Math.abs(this.angle) < 0.05) { this.shut = true; said = 'shut'; }
    if (this.shut && Math.abs(this.angle) < 0.002 && Math.abs(this.speed) < 0.02) this.angle = this.speed = 0;
    this.part.rotation.y = this.angle;
    return said;
  }
}
