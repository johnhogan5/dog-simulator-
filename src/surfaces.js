// What the dog is standing on, so paws can sound and kick up the right thing.
// Traced from the ground photo inside the model. All shapes are [x, z] in meters.
// Names: grass, stone, driveway, mulch.
const poly = (type, ...pts) => ({ type, pts });
const rect = (type, x0, x1, z0, z1) => poly(type, [x0, z0], [x1, z0], [x1, z1], [x0, z1]);

// First match wins, so small things on top come first.
const SHAPES = [
  rect('stone', -1.3, 1.3, -0.1, 1.95),            // front steps
  rect('stone', 2.8, 5.2, -14.35, -12.0),          // side door steps
  rect('stone', -11.4, -3.2, -15.95, -6.5),        // patio
  rect('stone', -5.7, -3.2, -8.8, -6.4),           // back door nook
  rect('stone', -7.3, -4.6, -20.2, -15.8),         // back stairs
  rect('driveway', -14.1, 14.1, 18.25, 19.6),      // street
  rect('stone', -14.1, 14.1, 15.25, 16.95),        // sidewalk
  rect('stone', 5.8, 9.7, 16.9, 18.3),             // driveway apron
  rect('stone', -5.85, -4.85, 16.9, 18.3),         // walk to the curb
  poly('driveway', [5.8, 15.3], [6.6, 6], [6.95, 2.6], [6.95, -3.5], [6.0, -5.5], [6.0, -11.6],
    [2.85, -11.6], [2.85, -20.15], [9.75, -20.15], [9.75, 2], [9.5, 15.3]),
  poly('stone', [-5.85, 15.3], [-5.15, 11.9], [-4.0, 9.2], [-2.4, 6.75], [-1.1, 5.0], [-0.65, 1.9],
    [0.4, 1.9], [0.45, 2.55], [4.2, 2.6], [6.0, 1.9], [6.0, 0], [6.95, 0], [6.7, 3.9], [0.4, 3.65],
    [-0.05, 5.2], [-1.4, 7.2], [-3.05, 9.6], [-4.2, 12.1], [-4.85, 15.3]),  // front walk and flagstones
  rect('grass', -11.45, 2.7, -27.5, -20.1),        // back lawn
  poly('grass', [-14.1, 18.3], [-14.1, 1.9], [-11.4, 3.2], [-6.6, 2.3], [-0.6, 2.6], [-0.6, 3.5], [14.1, 3.5], [14.1, 18.3]),
  rect('grass', 9.7, 14.1, 2.2, 3.6),
  rect('grass', -14.1, -10.4, -5.5, 2.4),          // strip beside the house
];

function inside(pts, x, z) {
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, zi] = pts[i], [xj, zj] = pts[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) hit = !hit;
  }
  return hit;
}

export function surfaceAt(x, z) {
  for (const s of SHAPES) if (inside(s.pts, x, z)) return s.type;
  return 'mulch';
}
