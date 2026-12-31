// Where the leaves are, as a grid of small cubes read from the model, so the camera can keep out of them.
// Nothing bumps into this. It only answers "is this point in the leaves?"
const CELL = .15, FROM = [-19, -4, -36], SIZE = [254, 60, 400];       // 38 m by 9 m by 60 m

export class LeafMap {
  constructor() { this.bits = new Uint8Array(SIZE[0] * SIZE[1] * SIZE[2] >> 3); }
  index(x, y, z) {
    const i = Math.floor((x - FROM[0]) / CELL), j = Math.floor((y - FROM[1]) / CELL), k = Math.floor((z - FROM[2]) / CELL);
    return i < 1 || j < 1 || k < 1 || i > SIZE[0] - 2 || j > SIZE[1] - 2 || k > SIZE[2] - 2 ? -1 : (k * SIZE[1] + j) * SIZE[0] + i;
  }
  has(x, y, z) { const n = this.index(x, y, z); return n >= 0 && (this.bits[n >> 3] >> (n & 7) & 1) === 1; }

  // p: corner positions, index: three corners to a triangle
  add(p, index) {
    for (let t = 0; t < index.length; t += 3) {
      const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3, ax = p[a], ay = p[a + 1], az = p[a + 2];
      if (ay > 5.5 || Math.abs(ax) > 20 || az > 25 || az < -37) continue;
      const ux = p[b] - ax, uy = p[b + 1] - ay, uz = p[b + 2] - az, vx = p[c] - ax, vy = p[c + 1] - ay, vz = p[c + 2] - az;
      const n = Math.max(1, Math.ceil(Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz)) / .12));
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const k = this.index(ax + (ux * i + vx * j) / n, ay + (uy * i + vy * j) / n, az + (uz * i + vz * j) / n); if (k >= 0) this.bits[k >> 3] |= 1 << (k & 7); }
    }
  }
  // One cube bigger all round, which gives the camera some room.
  grow() {
    const old = this.bits.slice(), near = [1, SIZE[0], SIZE[0] * SIZE[1]], steps = [];
    for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) for (const k of [-1, 0, 1]) if (Math.abs(i) + Math.abs(j) + Math.abs(k) < 3) steps.push(i * near[0] + j * near[1] + k * near[2]);
    for (let b = 0; b < old.length; b++) if (old[b]) for (let q = 0; q < 8; q++) if (old[b] >> q & 1) for (const s of steps) { const n = b * 8 + q + s; if (n >= 0 && n < old.length * 8) this.bits[n >> 3] |= 1 << (n & 7); }
  }

  // How far back the eye should sit along a line that is open for `free` meters. In front of the leaves when that leaves
  // a decent view, else past them, else where it was going to be. Leaves still in the way are faded in the drawing.
  room(from, dir, free) {
    let first = free, last = 0;
    for (let r = .8; r <= free; r += .1) if (this.has(from.x + dir.x * r, from.y + dir.y * r, from.z + dir.z * r)) { if (first === free) first = r - .1; } else last = r;
    return first === free || first >= 1.6 ? first : last > 1.2 ? last : first >= .9 ? first : free;
  }
}
