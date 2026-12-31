// What the dog is standing on, so paws can sound and kick up the right thing.
// Traced from the ground parts of the model. All shapes are [x, z] in meters.
// Names: grass, stone, driveway, mulch.
const poly = (type, ...pts) => ({ type, pts });
const rect = (type, x0, x1, z0, z1) => poly(type, [x0, z0], [x1, z0], [x1, z1], [x0, z1]);

// First match wins, so small things on top come first.
const SHAPES = [
  rect('stone', -1.4, 1.1, 0, 1.72),               // front steps
  rect('stone', -11.3, -3.2, -15.85, -6.5),        // patio
  rect('stone', -7.2, -4.7, -20.1, -15.8),         // back stairs
  rect('driveway', -14.1, 14.1, 18.25, 19.6),      // street
  rect('stone', -14.1, 14.1, 15.25, 16.95),        // sidewalk
  poly('stone', [5.75, 16.9], [9.6, 16.9], [9.8, 18.3], [5.4, 18.3]),     // driveway apron
  rect('stone', -5.85, -4.85, 16.9, 18.3),         // walk to the curb
  poly('driveway', [5.7, 15.3], [6.25, 10.3], [6.6, 6], [7.02, 2.4], [7.02, -3.4], [5.66, -6.1], [5.66, -11.65],
    [2.9, -11.65], [2.9, -14.9], [3.1, -14.9], [3.1, -20.15], [9.75, -20.15], [9.75, 6.5], [9.45, 15.3]),
  poly('stone', [-5.85, 15.3], [-5.2, 11.9], [-4.05, 9.2], [-2.45, 6.75], [-1.15, 5.0], [-0.62, 1.7],
    [0.46, 1.7], [0.5, 1.85], [7.02, 1.85], [6.7, 3.95], [0.35, 3.95],
    [-0.1, 5.2], [-1.45, 7.2], [-3.1, 9.6], [-4.25, 12.1], [-4.9, 15.3]),  // front walk and flagstones
  poly('grass', [-11.45, -20.1], [2.55, -20.1], [2.55, -25.6], [2.2, -26.4], [1.7, -26.9], [0.8, -27.35], [-0.3, -27.7],
    [-10.3, -27.7], [-10.97, -27.4], [-11.3, -26.9], [-11.45, -26]),       // back lawn
  poly('grass', [-14.1, 18.3], [-14.1, 2.95], [-13.3, 2.8], [-11.7, 2.15], [-10.2, 1.55], [-9.45, 1.4], [-8.7, 1.55], [-7.2, 2.15], [-6, 2.6],
    [-0.6, 2.6], [-0.6, 3.65], [9.7, 3.65], [9.7, 2.05], [10.4, 2], [11.9, 2.2], [13.4, 2.75], [14.1, 3], [14.1, 18.3]),   // front lawn
  poly('grass', [-14.1, -1.15], [-13.3, -0.95], [-11.9, -0.65], [-10.36, -0.6], [-10.2, -1.3], [-10.5, -1.95], [-11.1, -2.5],
    [-11.6, -3.15], [-12.04, -4.05], [-12.5, -4.65], [-13.26, -5.55], [-14.1, -6.1]),    // beside the house
  poly('grass', [-3.2, -14.75], [3.15, -14.75], [3.15, -16.9], [1, -16.9], [-0.8, -16.7], [-2, -16.35], [-2.6, -16.1], [-3.2, -15.85]),   // from the side gate to the patio
];
const STONE = 0.3;
let stones = [];
// The stepping stones by the side gate, from world.json: a list of [x, z].
export const layStones = list => { stones = list; };

function inside(pts, x, z) {
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, zi] = pts[i], [xj, zj] = pts[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) hit = !hit;
  }
  return hit;
}

export function surfaceAt(x, z) {
  for (const [a, b] of stones) if (Math.hypot(x - a, z - b) < STONE) return 'stone';
  for (const s of SHAPES) if (inside(s.pts, x, z)) return s.type;
  return 'mulch';
}
