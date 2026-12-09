import { problem } from "../result.mjs";
import { textWidth } from "../render/text.mjs";
import { buildLayers, linkNeighbors, need } from "./graph.mjs";
import { orderLayers } from "./order.mjs";
import { assignTracks } from "./tracks.mjs";
import { SPACING, measureNode, placeVertices } from "./place.mjs";

/** @import { Flow, FlowNode, FlowEdge, FlowGroup } from '../flow/validate.mjs' */
/** @import { Problem } from '../result.mjs' */
/** @import { Vertex } from './graph.mjs' */
/** @import { Box } from './place.mjs' */

/**
 * @typedef {{ x: number, y: number }} Point
 * @typedef {{ node: FlowNode, box: Box }} PlacedNode
 * @typedef {{ edge: FlowEdge, points: Point[], label: Point }} PlacedEdge
 * @typedef {{ group: FlowGroup, box: Box }} PlacedGroup
 * @typedef {{ horizontal: boolean, width: number, height: number, nodes: PlacedNode[], edges: PlacedEdge[], groups: PlacedGroup[], warnings: Problem[] }} Layout
 */

const GROUP_PAD = 18;
const GROUP_HEAD = 22;

/**
 * @param {Vertex[]} chain
 * @param {Map<string, Box>} boxes
 * @param {boolean} horizontal
 * @param {boolean} reversed
 * @returns {{ points: Point[], label: Point }}
 */
function routeEdge(chain, boxes, horizontal, reversed) {
  const points = chain.map((vertex, index) => {
    const box = need(boxes, vertex.key);
    const center = { x: box.x + box.w / 2, y: box.y + box.h / 2 };
    if (vertex.node === null) return center;
    const side = index === 0 ? 0.5 : -0.5;
    return horizontal
      ? { x: center.x + side * box.w, y: center.y }
      : { x: center.x, y: center.y + side * box.h };
  });
  if (reversed) points.reverse();
  const middle = Math.floor((points.length - 1) / 2);
  const [a, b] = [points[middle], points[middle + 1]];
  if (a === undefined || b === undefined)
    throw new Error("An edge chain needs two vertices.");
  return { points, label: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
}

/**
 * @param {Flow} flow
 * @param {PlacedNode[]} nodes
 * @returns {PlacedGroup[]}
 */
function placeGroups(flow, nodes) {
  return flow.groups.flatMap((group) => {
    const members = nodes
      .filter((placed) => placed.node.group === group.id)
      .map((placed) => placed.box);
    if (members.length === 0) return [];
    const x = Math.min(...members.map((box) => box.x)) - GROUP_PAD;
    const y = Math.min(...members.map((box) => box.y)) - GROUP_PAD - GROUP_HEAD;
    const right = Math.max(...members.map((box) => box.x + box.w)) + GROUP_PAD;
    const bottom = Math.max(...members.map((box) => box.y + box.h)) + GROUP_PAD;
    const labelWidth = Math.ceil(textWidth(group.label, 11) * 1.15) + 28;
    return [
      {
        group,
        box: { x, y, w: Math.max(right - x, labelWidth), h: bottom - y },
      },
    ];
  });
}

/**
 * @param {Box} a
 * @param {Box} b
 */
function intersects(a, b) {
  return (
    a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
  );
}

/**
 * @param {PlacedNode[]} nodes
 * @param {PlacedGroup[]} groups
 * @returns {Problem[]}
 */
function findGroupOverlaps(nodes, groups) {
  return groups.flatMap(({ group, box }) =>
    nodes.flatMap(({ node, box: nodeBox }, index) => {
      if (node.group === group.id || !intersects(box, nodeBox)) return [];
      const message = `The rectangle of group "${group.id}" covers node "${node.id}", which is not a member.`;
      return [problem("layout/group-overlap", `$.nodes[${index}]`, message)];
    }),
  );
}

/**
 * @param {Flow} flow
 * @param {boolean} horizontal
 */
function rankGap(flow, horizontal) {
  const widest = Math.max(
    0,
    ...flow.edges.map((edge) => textWidth(edge.label, 11.5)),
  );
  if (horizontal) return SPACING.rank + Math.ceil(widest);
  return SPACING.rank + (widest > 0 ? 16 : 0);
}

/**
 * @param {Flow} flow
 * @returns {Layout}
 */
export function layoutFlow(flow) {
  const horizontal = flow.direction === "right";
  const { layers, chains, arcs } = buildLayers(flow, measureNode);
  const links = linkNeighbors(chains);
  assignTracks(flow, layers, chains);
  orderLayers(layers, links);
  const boxes = placeVertices(
    layers,
    links,
    horizontal,
    rankGap(flow, horizontal),
  );
  const nodes = flow.nodes.map((node) => ({ node, box: need(boxes, node.id) }));
  const groups = placeGroups(flow, nodes);
  const edges = flow.edges.map((edge, index) => {
    const chain = chains[index];
    const arc = arcs[index];
    if (chain === undefined || arc === undefined)
      throw new Error("Each edge needs one chain.");
    return { edge, ...routeEdge(chain, boxes, horizontal, arc.reversed) };
  });
  const occupied = [...boxes.values(), ...groups.map((placed) => placed.box)];
  return {
    horizontal,
    width: Math.ceil(
      Math.max(...occupied.map((box) => box.x + box.w)) + SPACING.margin,
    ),
    height: Math.ceil(
      Math.max(...occupied.map((box) => box.y + box.h)) + SPACING.margin,
    ),
    nodes,
    edges,
    groups,
    warnings: findGroupOverlaps(nodes, groups),
  };
}
