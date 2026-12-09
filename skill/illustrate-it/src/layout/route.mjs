import { textWidth } from "../render/text.mjs";
import { need } from "./graph.mjs";

/** @import { Arc, Graph, GraphEdge, Vertex } from './graph.mjs' */
/** @import { Box } from './place.mjs' */

/**
 * A Route holds the points of one edge, ordered from its from node to its to node.
 * A loop Route connects a node to itself. Its four points are the control points of one cubic curve.
 * @typedef {{ x: number, y: number }} Point
 * @typedef {'start' | 'middle' | 'end'} Anchor
 * @typedef {{ points: Point[], label: Point, anchor: Anchor, loop: boolean }} Route
 * @typedef {{ slot: string, other: number, room: number }} Attachment
 */

const PORT_GAP = 20;
const SIDE_INSET = 8;
const LOOP = Object.freeze({ near: 20, far: 56, rise: 30 });

/**
 * Returns one offset per chain end. The offsets spread the edges that attach to one side of a node.
 * The edges of one side keep the order of their neighbor vertices, so the edges do not cross at the node.
 * @param {Vertex[][]} chains
 * @param {Map<string, Box>} boxes
 * @param {boolean} horizontal
 * @returns {Map<string, number>} keys are "<chain index> tail" and "<chain index> head".
 */
function assignPorts(chains, boxes, horizontal) {
  /** @param {Vertex} vertex */
  const measure = (vertex) => {
    const box = need(boxes, vertex.key);
    return horizontal
      ? { center: box.y + box.h / 2, room: box.h - 2 * SIDE_INSET }
      : { center: box.x + box.w / 2, room: box.w - 2 * SIDE_INSET };
  };
  /** @type {Map<string, Attachment[]>} */
  const sides = new Map();
  /**
   * @param {string} side
   * @param {string} slot
   * @param {Vertex} own
   * @param {Vertex} neighbor
   */
  const attach = (side, slot, own, neighbor) => {
    const other = measure(neighbor).center;
    const entry = { slot, other, room: measure(own).room };
    sides.set(side, [...(sides.get(side) ?? []), entry]);
  };
  chains.forEach((chain, index) => {
    const [tail, next] = [chain[0], chain[1]];
    const [previous, head] = [chain.at(-2), chain.at(-1)];
    if (!tail || !next || !previous || !head) return;
    attach(`${tail.key} out`, `${index} tail`, tail, next);
    attach(`${head.key} in`, `${index} head`, head, previous);
  });
  /** @type {Map<string, number>} */
  const offsets = new Map();
  for (const attached of sides.values()) {
    const last = attached.length - 1;
    const room = Math.max(0, attached[0]?.room ?? 0);
    const step = Math.min(PORT_GAP, room / Math.max(1, last));
    attached.sort((a, b) => a.other - b.other);
    attached.forEach((entry, position) =>
      offsets.set(entry.slot, (position - last / 2) * step),
    );
  }
  return offsets;
}

/**
 * Two edges that connect the same two nodes run side by side.
 * Returns -1 for the first edge of such a set and 1 for the last edge. The label goes on that side.
 * @param {Graph} graph
 * @returns {Map<number, number>} keys are edge indexes.
 */
function findLabelSides(graph) {
  /** @type {Map<string, number[]>} */
  const sets = new Map();
  graph.edges.forEach((edge, index) => {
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
 * Places the label at the middle segment.
 * @param {Point[]} points
 * @param {boolean} horizontal
 * @param {number} labelSide
 * @returns {{ label: Point, anchor: Anchor }}
 */
function placeLabel(points, horizontal, labelSide) {
  const middle = Math.floor((points.length - 1) / 2);
  const [a, b] = [points[middle], points[middle + 1]];
  if (a === undefined || b === undefined)
    throw new Error("An edge chain needs two vertices.");
  const [x, y] = [(a.x + b.x) / 2, (a.y + b.y) / 2];
  if (labelSide === 0) return { label: { x, y: y - 5 }, anchor: "middle" };
  if (horizontal) {
    const label = { x, y: y + (labelSide < 0 ? -5 : 14) };
    return { label, anchor: "middle" };
  }
  return labelSide < 0
    ? { label: { x: x - 7, y: y + 4 }, anchor: "end" }
    : { label: { x: x + 7, y: y + 4 }, anchor: "start" };
}

/**
 * @param {Vertex[]} chain
 * @param {Map<string, Box>} boxes
 * @param {boolean} horizontal
 * @param {{ tail: number, head: number }} ports
 * @returns {Point[]} ordered from the tail of the chain to its head.
 */
function chainPoints(chain, boxes, horizontal, ports) {
  return chain.map((vertex, index) => {
    const box = need(boxes, vertex.key);
    const center = { x: box.x + box.w / 2, y: box.y + box.h / 2 };
    if (vertex.carrier) return center;
    const [side, across] = index === 0 ? [0.5, ports.tail] : [-0.5, ports.head];
    return horizontal
      ? { x: center.x + side * box.w, y: center.y + across }
      : { x: center.x + across, y: center.y + side * box.h };
  });
}

/**
 * Draws the loop above the top side of the box. The label starts to the right of the loop.
 * @param {Box} box
 * @returns {Route}
 */
function routeLoop(box) {
  const [near, far, top] = [box.x + LOOP.near, box.x + LOOP.far, box.y];
  const points = [
    { x: near, y: top },
    { x: near, y: top - LOOP.rise },
    { x: far, y: top - LOOP.rise },
    { x: far, y: top },
  ];
  const label = { x: far + 8, y: top - 8 };
  return { points, label, anchor: "start", loop: true };
}

/**
 * Returns the width that a node needs so that the label of each of its loops ends above the node.
 * @param {string} id
 * @param {GraphEdge[]} edges
 * @returns {number}
 */
export function loopWidth(id, edges) {
  const loops = edges.filter((edge) => edge.from === id && edge.to === id);
  const widths = loops.map((edge) => Math.ceil(textWidth(edge.label, 11.5)));
  return Math.max(0, ...widths.map((width) => LOOP.far + width + 18));
}

/**
 * Pairs each edge with its Route.
 * @template E
 * @param {E[]} edges
 * @param {Route[]} routes - in the order of the edges.
 * @returns {{ edge: E, route: Route }[]}
 */
export function pairRoutes(edges, routes) {
  return edges.flatMap((edge, index) => {
    const route = routes[index];
    return route === undefined ? [] : [{ edge, route }];
  });
}

/**
 * Returns one Route per edge, in the order of graph.edges.
 * @param {Graph} graph
 * @param {Vertex[][]} chains
 * @param {Arc[]} arcs
 * @param {Map<string, Box>} boxes
 * @param {boolean} horizontal
 * @returns {Route[]}
 */
export function routeEdges(graph, chains, arcs, boxes, horizontal) {
  const offsets = assignPorts(chains, boxes, horizontal);
  const labelSides = findLabelSides(graph);
  /** @type {Map<number, Route>} */
  const routes = new Map();
  chains.forEach((chain, index) => {
    const arc = arcs[index];
    if (arc === undefined) throw new Error("Each chain needs one arc.");
    const ports = {
      tail: offsets.get(`${index} tail`) ?? 0,
      head: offsets.get(`${index} head`) ?? 0,
    };
    const points = chainPoints(chain, boxes, horizontal, ports);
    if (arc.reversed) points.reverse();
    const labelSide = labelSides.get(arc.index) ?? 0;
    const label = placeLabel(points, horizontal, labelSide);
    routes.set(arc.index, { points, ...label, loop: false });
  });
  return graph.edges.map(
    (edge, index) => routes.get(index) ?? routeLoop(need(boxes, edge.from)),
  );
}
