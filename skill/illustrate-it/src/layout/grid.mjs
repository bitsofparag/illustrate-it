import { sampleCurves } from "./curve.mjs";

/** @import { Curve } from './curve.mjs' */
/** @import { Box } from './place.mjs' */
/** @import { Point } from './route.mjs' */

/**
 * A Grid holds sample points of every edge curve. Each key names one square cell with the side CELL.
 * Each entry holds one point and the index of its edge. A lookup reads only the cells that a box touches.
 * @typedef {Map<string, { edge: number, point: Point }[]>} Grid
 */

// An edge label box is wider and taller than this spacing, so a curve cannot pass through it between two points.
const SAMPLE_SPACING = 8;
const CELL = 64;

/**
 * @param {Curve[][]} curvesPerEdge
 * @returns {Grid}
 */
export function indexCurves(curvesPerEdge) {
  /** @type {Grid} */
  const grid = new Map();
  curvesPerEdge.forEach((curves, edge) => {
    for (const point of sampleCurves(curves, SAMPLE_SPACING)) {
      const key = `${Math.floor(point.x / CELL)} ${Math.floor(point.y / CELL)}`;
      grid.set(key, [...(grid.get(key) ?? []), { edge, point }]);
    }
  });
  return grid;
}

/**
 * Returns the index of each edge whose curve passes through the box.
 * @param {Box} box
 * @param {Grid} grid
 * @returns {Set<number>}
 */
export function edgesIn(box, grid) {
  const [right, bottom] = [box.x + box.w, box.y + box.h];
  /** @type {Set<number>} */
  const found = new Set();
  for (let x = Math.floor(box.x / CELL); x <= Math.floor(right / CELL); x++) {
    for (
      let y = Math.floor(box.y / CELL);
      y <= Math.floor(bottom / CELL);
      y++
    ) {
      for (const { edge, point } of grid.get(`${x} ${y}`) ?? []) {
        const inside =
          point.x > box.x &&
          point.x < right &&
          point.y > box.y &&
          point.y < bottom;
        if (inside) found.add(edge);
      }
    }
  }
  return found;
}
