import { textWidth } from "../render/text.mjs";
import { need } from "./graph.mjs";

/** @import { Arc, Graph, GraphEdge, Vertex } from './graph.mjs' */
/** @import { Box } from './place.mjs' */

/**
 * A Trace holds the points of one edge, ordered from its from node to its to node.
 * A loop Trace connects a node to itself. Its four points are the control points of one cubic curve.
 * spot is the label position when the path of the edge fixes it. Only a loop fixes it.
 * A Route is a Trace with the final label position.
 * @typedef {{ x: number, y: number }} Point
 * @typedef {'start' | 'middle' | 'end'} Anchor
 * @typedef {{ label: Point, anchor: Anchor }} LabelSpot
 * @typedef {{ points: Point[], loop: boolean, spot: LabelSpot | null }} Trace
 * @typedef {{ points: Point[], loop: boolean, label: Point, anchor: Anchor }} Route
 * @typedef {{ slot: string, other: number, room: number }} Attachment
 */

const PORT_GAP = 20;
const SIDE_INSET = 8;
const LOOP = Object.freeze({ near: 20, far: 56, rise: 30, half: 12 });
const LABEL_SIZE = 11.5;
/** @type {Anchor} */
const START = "start";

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
 * Draws the loop outside one side of the box, where no other edge attaches.
 * The side is the top when ranks run right, and the right side when ranks run down.
 * @param {Box} box
 * @param {boolean} horizontal
 * @returns {Trace}
 */
function routeLoop(box, horizontal) {
  if (horizontal) {
    const [near, far, top] = [box.x + LOOP.near, box.x + LOOP.far, box.y];
    const points = [
      { x: near, y: top },
      { x: near, y: top - LOOP.rise },
      { x: far, y: top - LOOP.rise },
      { x: far, y: top },
    ];
    const spot = { label: { x: far + 8, y: top - 8 }, anchor: START };
    return { points, loop: true, spot };
  }
  const [right, middle] = [box.x + box.w, box.y + box.h / 2];
  const points = [
    { x: right, y: middle - LOOP.half },
    { x: right + LOOP.rise, y: middle - LOOP.half },
    { x: right + LOOP.rise, y: middle + LOOP.half },
    { x: right, y: middle + LOOP.half },
  ];
  const spot = {
    label: { x: right + LOOP.rise, y: middle + 4 },
    anchor: START,
  };
  return { points, loop: true, spot };
}

/**
 * Returns the width of the widest loop label of one node, or -1 when the node has no loop.
 * @param {string} id
 * @param {GraphEdge[]} edges
 */
function widestLoopLabel(id, edges) {
  const loops = edges.filter((edge) => edge.from === id && edge.to === id);
  return Math.max(
    -1,
    ...loops.map((edge) => Math.ceil(textWidth(edge.label, LABEL_SIZE))),
  );
}

/**
 * Returns the width that a node needs so that the label of each of its loops ends above the node.
 * The result is 0 for a node without a loop. layoutGraph uses it when ranks run right.
 * @param {string} id
 * @param {GraphEdge[]} edges
 * @returns {number}
 */
export function loopWidth(id, edges) {
  const widest = widestLoopLabel(id, edges);
  return widest < 0 ? 0 : LOOP.far + widest + 18;
}

/**
 * Returns the free room that a node needs beside it for its loops and their labels.
 * The result is 0 for a node without a loop. layoutGraph uses it when ranks run down.
 * @param {string} id
 * @param {GraphEdge[]} edges
 * @returns {number}
 */
export function loopSideRoom(id, edges) {
  const widest = widestLoopLabel(id, edges);
  return widest < 0 ? 0 : LOOP.rise + widest + 6;
}

/**
 * Pairs each edge with the route or the trace at the same index.
 * @template E, R
 * @param {E[]} edges
 * @param {R[]} routes - in the order of the edges.
 * @returns {{ edge: E, route: R }[]}
 */
export function pairRoutes(edges, routes) {
  return edges.flatMap((edge, index) => {
    const route = routes[index];
    return route === undefined ? [] : [{ edge, route }];
  });
}

/**
 * Returns one Trace per edge, in the order of graph.edges.
 * @param {Graph} graph
 * @param {Vertex[][]} chains
 * @param {Arc[]} arcs
 * @param {Map<string, Box>} boxes
 * @param {boolean} horizontal
 * @returns {Trace[]}
 */
export function routeEdges(graph, chains, arcs, boxes, horizontal) {
  const offsets = assignPorts(chains, boxes, horizontal);
  /** @type {Map<number, Trace>} */
  const traces = new Map();
  chains.forEach((chain, index) => {
    const arc = arcs[index];
    if (arc === undefined) throw new Error("Each chain needs one arc.");
    const ports = {
      tail: offsets.get(`${index} tail`) ?? 0,
      head: offsets.get(`${index} head`) ?? 0,
    };
    const points = chainPoints(chain, boxes, horizontal, ports);
    if (arc.reversed) points.reverse();
    traces.set(arc.index, { points, loop: false, spot: null });
  });
  return graph.edges.map(
    (edge, index) =>
      traces.get(index) ?? routeLoop(need(boxes, edge.from), horizontal),
  );
}
