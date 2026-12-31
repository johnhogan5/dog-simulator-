// Reads world.json. Tested against house_and_yard.glb.
export function readWorld(w) {
  const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const heights = new Int16Array(bytes(w.heights_cm_int16_base64).buffer);
  const blocks = bytes(w.blocks_uint8_base64);
  const { cell, cols, rows, x0, z0 } = w;
  const at = (x, z) => {
    const c = Math.floor((x - x0) / cell), r = Math.floor((z0 - z) / cell);
    return c < 0 || r < 0 || c >= cols || r >= rows ? -1 : r * cols + c;
  };
  return {
    // height of the ground, patio, steps or stairs under a point, in meters
    ground: (x, z) => { const i = at(x, z); return i < 0 ? null : heights[i] / 100; },
    // 0 open, 1 solid, 2 low bush. Off the map counts as solid.
    block: (x, z) => { const i = at(x, z); return i < 0 ? 1 : blocks[i]; },
    // can something with this radius stand at x,z when it is now at height y?
    canStand(x, z, y, radius = 0.25, stepUp = 0.33) {
      for (let a = 0; a < 8; a++) {
        const px = x + Math.cos(a * Math.PI / 4) * radius, pz = z + Math.sin(a * Math.PI / 4) * radius;
        if (this.block(px, pz) === 1) return false;
      }
      return this.ground(x, z) - y <= stepUp;
    },
    spots: w.spots, lot: w.lot_corners_xz
  };
}
