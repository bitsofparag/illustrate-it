import { textWidth } from "../render/text.mjs";
import { curvesOf, pointAlong } from "./curve.mjs";
import { edgesIn, indexCurves } from "./grid.mjs";
import { need } from "./graph.mjs";
import { intersects } from "./place.mjs";
import { pairRoutes } from "./route.mjs";

/** @import { Curve } from './curve.mjs' */
/** @import { Grid } from './grid.mjs' */
/** @import { GraphEdge } from './graph.mjs' */
/** @import { Box } from './place.mjs' */
/** @import { Anchor, LabelSpot, Point, Route, Trace } from './route.mjs' */

/**
 * A Scene holds what a label must not cover. boxes holds the node boxes. headers holds the group label areas.
 * A Placement names the side of a curve point that the label takes.
 * rise is -1 above the point, 1 below it, and 0 level with it. side is -1 left, 1 right, and 0 centered.
 * @typedef {{ boxes: Box[], headers: Box[], width: number, height: number }} Scene
 * @typedef {{ rise: number, side: number }} Placement
 */

const FONT_SIZE = 11.5;
const ASCENT = 9.5;
const HEIGHT = 12.5;
const CLEARANCE = 1;
const OTHER_CLEARANCE = 6;
// The positions along the edge that a label tries, nearest to the middle first.
const POSITIONS = [0.5, 0.35, 0.65, 0.2, 0.8];
const COST = Object.freeze({
  header: 3,
  line: 4,
  box: 10,
  label: 10,
  outside: 20,
});
const BASELINE = new Map([
  [-1, -5],
  [0, 4],
  [1, 14],
]);
/** @type {Map<number, Anchor>} */
const ANCHOR = new Map([
  [-1, "end"],
  [0, "middle"],
  [1, "start"],
]);
/** @type {Map<Anchor, number>} */
const SHIFT = new Map([
  ["start", 0],
  ["middle", -0.5],
  ["end", -1],
]);
const ABOVE = Object.freeze({ rise: -1, side: 0 });
const BELOW = Object.freeze({ rise: 1, side: 0 });
const RIGHT = Object.freeze({ rise: 0, side: 1 });
const LEFT = Object.freeze({ rise: 0, side: -1 });
const CORNERS = [
  { rise: -1, side: 1 },
  { rise: 1, side: 1 },
  { rise: -1, side: -1 },
  { rise: 1, side: -1 },
];
// A label goes above or below a line that runs right, and beside a line that runs down.
const ORDER = Object.freeze({
  right: [ABOVE, BELOW, ...CORNERS, RIGHT, LEFT],
  down: [RIGHT, LEFT, ...CORNERS, ABOVE, BELOW],
});

/**
 * @param {Point} point
 * @param {Placement} placement
 * @returns {LabelSpot}
 */
function spotAt(point, { rise, side }) {
  const gap = rise === 0 ? 7 : 4;
  return {
    label: { x: point.x + side * gap, y: point.y + need(BASELINE, rise) },
    anchor: need(ANCHOR, side),
  };
}

/**
 * Returns the box that the text of one edge label covers.
 * @param {string} text
 * @param {LabelSpot} spot
 * @returns {Box}
 */
export function labelBox(text, { label, anchor }) {
  const w = textWidth(text, FONT_SIZE);
  return {
    x: label.x + need(SHIFT, anchor) * w,
    y: label.y - ASCENT,
    w,
    h: HEIGHT,
  };
}

/**
 * @param {Box} box
 * @param {number} margin
 * @returns {Box}
 */
function pad(box, margin) {
  return {
    x: box.x - margin,
    y: box.y - margin,
    w: box.w + 2 * margin,
    h: box.h + 2 * margin,
  };
}

/**
 * Returns the cost of one label box. The cost is 0 when the box covers nothing.
 * A label keeps more distance from the curve of another edge than from its own curve,
 * so the reader sees which edge the label belongs to.
 * @param {Box} box
 * @param {number} own - the index of the edge of the label.
 * @param {Scene} scene
 * @param {Grid} grid
 * @param {Box[]} taken - the boxes of the labels that have a position.
 * @returns {number}
 */
function penalty(box, own, scene, grid, taken) {
  const near = pad(box, CLEARANCE);
  /** @param {Box[]} others */
  const count = (others) =>
    others.filter((other) => intersects(near, other)).length;
  const others = edgesIn(pad(box, OTHER_CLEARANCE), grid);
  others.delete(own);
  const crossed = others.size + (edgesIn(near, grid).has(own) ? 1 : 0);
  const outside =
    box.x < 0 ||
    box.y < 0 ||
    box.x + box.w > scene.width ||
    box.y + box.h > scene.height;
  return (
    COST.box * count(scene.boxes) +
    COST.label * count(taken) +
    COST.header * count(scene.headers) +
    COST.line * crossed +
    (outside ? COST.outside : 0)
  );
}

/**
 * Two edges that connect the same two nodes run side by side.
 * Returns -1 for the first edge of such a set and 1 for the last edge. The label prefers that side.
 * @param {GraphEdge[]} edges
 * @returns {Map<number, number>} keys are edge indexes.
 */
function findLabelSides(edges) {
  /** @type {Map<string, number[]>} */
  const sets = new Map();
  edges.forEach((edge, index) => {
    const key = [edge.from, edge.to].sort().join(" ");
    sets.set(key, [...(sets.get(key) ?? []), index]);
  });
  /** @type {Map<number, number>} */
  const labelSides = new Map();
  for (const indexes of sets.values()) {
    const [first, last] = [indexes[0], indexes.at(-1)];
    if (first === undefined || last === undefined || first === last) continue;
    labelSides.set(first, -1);
    labelSides.set(last, 1);
  }
  return labelSides;
}

/**
 * Returns the side toward which an edge moves across the rank axis: -1, 0, or 1.
 * Edges that leave one node spread apart, so the label of an edge prefers that side.
 * @param {Curve[]} curves
 * @param {boolean} horizontal
 */
function drift(curves, horizontal) {
  const [first, last] = [pointAlong(curves, 0), pointAlong(curves, 1)];
  return Math.sign(horizontal ? last.y - first.y : last.x - first.x);
}

/**
 * Returns the placements in the order that a label tries them.
 * @param {boolean} horizontal
 * @param {number} labelSide - -1 or 1 to try that side of the edge first, or 0.
 * @returns {Placement[]}
 */
function orderPlacements(horizontal, labelSide) {
  const order = horizontal ? ORDER.right : ORDER.down;
  if (labelSide === 0) return order;
  /** @param {Placement} placement */
  const preferred = (placement) =>
    (horizontal ? placement.rise : placement.side) === labelSide;
  return [
    ...order.filter(preferred),
    ...order.filter((placement) => !preferred(placement)),
  ];
}

/**
 * Returns the first position with the lowest cost. The search stops at a position with the cost 0.
 * @param {Curve[]} curves
 * @param {Placement[]} placements
 * @param {(spot: LabelSpot) => number} judge
 * @returns {LabelSpot}
 */
function chooseSpot(curves, placements, judge) {
  let best = spotAt(pointAlong(curves, 0.5), ABOVE);
  let lowest = Infinity;
  for (const position of POSITIONS) {
    const point = pointAlong(curves, position);
    for (const placement of placements) {
      const spot = spotAt(point, placement);
      const cost = judge(spot);
      if (cost === 0) return spot;
      if (cost < lowest) [best, lowest] = [spot, cost];
    }
  }
  return best;
}

/**
 * Returns one Route per Trace. Each edge label gets the position that covers the fewest
 * nodes, labels, group labels, and edge curves. Edges take their positions in list order.
 * @param {GraphEdge[]} edges
 * @param {Trace[]} traces - in the order of the edges.
 * @param {Scene} scene
 * @param {boolean} horizontal
 * @returns {Route[]}
 */
export function placeLabels(edges, traces, scene, horizontal) {
  const drawn = pairRoutes(edges, traces).map(({ edge, route: trace }) => ({
    text: edge.label,
    trace,
    curves: curvesOf(trace, horizontal),
  }));
  const grid = indexCurves(drawn.map(({ curves }) => curves));
  const sides = findLabelSides(edges);
  const taken = drawn.flatMap(({ text, trace }) =>
    trace.spot === null || text === "" ? [] : [labelBox(text, trace.spot)],
  );
  return drawn.map(({ text, trace, curves }, index) => {
    const { points, loop } = trace;
    if (trace.spot !== null) return { points, loop, ...trace.spot };
    if (text === "")
      return { points, loop, ...spotAt(pointAlong(curves, 0.5), ABOVE) };
    const side = sides.get(index) ?? drift(curves, horizontal);
    const spot = chooseSpot(
      curves,
      orderPlacements(horizontal, side),
      (candidate) =>
        penalty(labelBox(text, candidate), index, scene, grid, taken),
    );
    taken.push(labelBox(text, spot));
    return { points, loop, ...spot };
  });
}
