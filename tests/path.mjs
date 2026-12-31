// Finds a walkable route on the map with the same rules as world.js, keeping a little off walls when it can.
export function findPath(t, a, b) {
  const { cell, cx, cz, map } = t, x0 = cx(0) - cell / 2, z0 = cz(0) + cell / 2;
  const cellOf = p => [Math.floor((p[0] - x0) / cell), Math.floor((z0 - p[2]) / cell)];
  const id = (c, r) => r * 1000 + c;
  for (const radius of [0.4, 0.32, 0.25]) {
    const start = cellOf(a), goal = cellOf(b), from = new Map([[id(...start), null]]), q = [start];
    for (let n = 0; n < q.length; n++) {
      const [c, r] = q[n];
      if (c === goal[0] && r === goal[1]) {
        const out = []; for (let k = q[n]; k; k = from.get(id(...k))) out.push([cx(k[0]), cz(k[1])]);
        return out.reverse();
      }
      for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        const k = [c + i, r + j]; if (from.has(id(...k))) continue;
        const x = cx(k[0]), z = cz(k[1]);
        if (t.isSolid(x, z) || map.block(x, z) || !map.canStand(x, z, map.ground(cx(c), cz(r)), radius)) continue;
        from.set(id(...k), [c, r]); q.push(k);
      }
    }
  }
  throw new Error('no route');
}
