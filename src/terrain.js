// Turns the walking map (world.json, through world.js) into shapes the physics engine can use.
import { readWorld } from '../world.js';

export const STEP_UP = 0.33;
export const CURB_Z = 18.1;              // the street is the edge
const EDGE = 0.2;

export function makeTerrain(json) {
  const map = readWorld(json);
  const { cell, cols, rows, x0, z0 } = json;
  const minX = x0 + EDGE, maxX = x0 + cols * cell - EDGE, minZ = z0 - rows * cell + EDGE, maxZ = CURB_Z;
  const cx = c => x0 + (c + 0.5) * cell, cz = r => z0 - (r + 0.5) * cell;
  const h = (c, r) => map.ground(cx(c < 0 ? 0 : c >= cols ? cols - 1 : c), cz(r < 0 ? 0 : r >= rows ? rows - 1 : r));

  // Ground height at a point, safe to call off the map.
  const ground = (x, z) => h(Math.floor((x - x0) / cell), Math.floor((z0 - z) / cell));

  // Same, but blended between cells on gentle ground so the dog glides. Steps and walls stay crisp.
  function groundSmooth(x, z) {
    const u = (x - x0) / cell - 0.5, v = (z0 - z) / cell - 0.5;
    const c = Math.floor(u), r = Math.floor(v), fu = u - c, fv = v - r;
    const a = h(c, r), b = h(c + 1, r), d = h(c, r + 1), e = h(c + 1, r + 1);
    if (Math.max(a, b, d, e) - Math.min(a, b, d, e) > 0.12) return ground(x, z);
    return (a * (1 - fu) + b * fu) * (1 - fv) + (d * (1 - fu) + e * fu) * fv;
  }

  // Merge cells into as few boxes as possible. key() returns null to skip, equal keys merge.
  function boxes(key) {
    const used = new Uint8Array(cols * rows), out = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      if (used[r * cols + c]) continue;
      const k = key(c, r);
      if (k === null) continue;
      let w = 1, d = 1;
      while (c + w < cols && !used[r * cols + c + w] && key(c + w, r) === k) w++;
      grow: while (r + d < rows) {
        for (let i = 0; i < w; i++) if (used[(r + d) * cols + c + i] || key(c + i, r + d) !== k) break grow;
        d++;
      }
      for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) used[(r + j) * cols + c + i] = 1;
      out.push({ x: x0 + (c + w / 2) * cell, z: z0 - (r + d / 2) * cell, hx: w * cell / 2, hz: d * cell / 2, key: k, c, r, w, d });
    }
    return out;
  }

  const solid = boxes((c, r) => map.block(cx(c), cz(r)) === 1 ? 1 : null);

  // Edges too high to walk up. The dog bumps into these from below and steps off them from above.
  const ledges = boxes((c, r) => {
    if (map.block(cx(c), cz(r)) === 1) return null;
    const y = h(c, r);
    return y - Math.min(h(c + 1, r), h(c - 1, r), h(c, r + 1), h(c, r - 1)) > STEP_UP ? Math.round(y * 20) / 20 : null;
  });

  return {
    map, ground, groundSmooth, boxes, solid, ledges, cell, cx, cz,
    bounds: { minX, maxX, minZ, maxZ }, spots: map.spots,
    inBush: (x, z) => map.block(x, z) === 2,
    isSolid: (x, z) => x < minX || x > maxX || z < minZ || z > maxZ || map.block(x, z) === 1,
  };
}
