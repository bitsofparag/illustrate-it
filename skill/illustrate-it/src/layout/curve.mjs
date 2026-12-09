import { pairs } from "./graph.mjs";

/** @import { Point } from './route.mjs' */

/**
 * A Curve holds the four control points of one cubic curve.
 * @typedef {[Point, Point, Point, Point]} Curve
 */

/**
 * Returns the curves of one edge. A loop is one curve.
 * Each other segment leaves its first point and enters its last point along the rank axis.
 * @param {{ points: Point[], loop: boolean }} trace
 * @param {boolean} horizontal
 * @returns {Curve[]}
 */
export function curvesOf({ points, loop }, horizontal) {
  if (loop) {
    const [a, b, c, d] = points;
    if (!a || !b || !c || !d) throw new Error("A loop needs four points.");
    return [[a, b, c, d]];
  }
  return pairs(points).map(([from, to]) => {
    const middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
    return horizontal
      ? [from, { x: middle.x, y: from.y }, { x: middle.x, y: to.y }, to]
      : [from, { x: from.x, y: middle.y }, { x: to.x, y: middle.y }, to];
  });
}

/**
 * @param {Curve} curve
 * @param {number} t - from 0 at the first point to 1 at the last point.
 * @returns {Point}
 */
function cubicAt([a, b, c, d], t) {
  const u = 1 - t;
  /** @param {(point: Point) => number} read */
  const mix = (read) =>
    u * u * u * read(a) +
    3 * u * u * t * read(b) +
    3 * u * t * t * read(c) +
    t * t * t * read(d);
  return { x: mix((point) => point.x), y: mix((point) => point.y) };
}

/**
 * Returns the point at one position along the curves. Each curve takes an equal part of the range.
 * @param {Curve[]} curves
 * @param {number} t - from 0 at the start of the first curve to 1 at the end of the last curve.
 * @returns {Point}
 */
export function pointAlong(curves, t) {
  const scaled = t * curves.length;
  const index = Math.min(curves.length - 1, Math.floor(scaled));
  const curve = curves[index];
  if (curve === undefined) throw new Error("An edge needs one curve.");
  return cubicAt(curve, scaled - index);
}

/**
 * Returns points on the curves. Two consecutive points are at most spacing apart.
 * @param {Curve[]} curves
 * @param {number} spacing
 * @returns {Point[]}
 */
export function sampleCurves(curves, spacing) {
  return curves.flatMap((curve, index) => {
    // The speed along a cubic curve is at most 3 times its longest control segment.
    const longest = Math.max(
      ...pairs(curve).map(([from, to]) =>
        Math.hypot(to.x - from.x, to.y - from.y),
      ),
    );
    const steps = Math.max(1, Math.ceil((3 * longest) / spacing));
    const first = index === 0 ? 0 : 1;
    return Array.from({ length: steps + 1 - first }, (_, step) =>
      cubicAt(curve, (step + first) / steps),
    );
  });
}
