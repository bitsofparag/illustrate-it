import { problem } from "../result.mjs";
import { textWidth } from "../render/text.mjs";
import { buildLayers, linkNeighbors, need } from "./graph.mjs";
import { orderLayers } from "./order.mjs";
import { SPACING, placeVertices } from "./place.mjs";
import { routeEdges } from "./route.mjs";
import { assignTracks } from "./tracks.mjs";

/** @import { Problem } from '../result.mjs' */
/** @import { Graph, GraphGroup } from './graph.mjs' */
/** @import { Box } from './place.mjs' */
/** @import { Route } from './route.mjs' */

/**
 * boxes holds one Box per node id. routes holds one Route per edge, in the order of graph.edges.
 * @typedef {{ group: GraphGroup, box: Box }} PlacedGroup
 * @typedef {{ horizontal: boolean, width: number, height: number, boxes: Map<string, Box>, routes: Route[], groups: PlacedGroup[], warnings: Problem[] }} Layout
 */

const GROUP_PAD = 18;
const GROUP_HEAD = 22;

/**
 * @param {Graph} graph
 * @param {Map<string, Box>} boxes
 * @returns {PlacedGroup[]}
 */
function placeGroups(graph, boxes) {
  return graph.groups.flatMap((group) => {
    const members = graph.nodes
      .filter((node) => node.group === group.id)
      .map((node) => need(boxes, node.id));
    if (members.length === 0) return [];
    const x = Math.min(...members.map((box) => box.x)) - GROUP_PAD;
    const y = Math.min(...members.map((box) => box.y)) - GROUP_PAD - GROUP_HEAD;
    const right = Math.max(...members.map((box) => box.x + box.w)) + GROUP_PAD;
    const bottom = Math.max(...members.map((box) => box.y + box.h)) + GROUP_PAD;
    const labelWidth = Math.ceil(textWidth(group.label, 11) * 1.15) + 28;
    const box = { x, y, w: Math.max(right - x, labelWidth), h: bottom - y };
    return [{ group, box }];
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
 * @param {Graph} graph
 * @param {Map<string, Box>} boxes
 * @param {PlacedGroup[]} groups
 * @returns {Problem[]}
 */
function findGroupOverlaps(graph, boxes, groups) {
  return groups.flatMap(({ group, box }) =>
    graph.nodes.flatMap((node, index) => {
      if (node.group === group.id || !intersects(box, need(boxes, node.id)))
        return [];
      const message = `The rectangle of group "${group.id}" covers node "${node.id}", which is not a member.`;
      return [problem("layout/group-overlap", `$.nodes[${index}]`, message)];
    }),
  );
}

/**
 * @param {Graph} graph
 * @param {boolean} horizontal
 */
function rankGap(graph, horizontal) {
  const between = graph.edges.filter((edge) => edge.from !== edge.to);
  const widest = Math.max(
    0,
    ...between.map((edge) => textWidth(edge.label, 11.5)),
  );
  if (horizontal) return SPACING.rank + Math.ceil(widest);
  return SPACING.rank + (widest > 0 ? 16 : 0);
}

/**
 * @param {Graph} graph
 * @returns {Layout}
 */
export function layoutGraph(graph) {
  const horizontal = graph.direction === "right";
  const { layers, chains, arcs } = buildLayers(graph);
  const links = linkNeighbors(chains);
  assignTracks(graph, layers, chains);
  orderLayers(layers, links);
  const gap = rankGap(graph, horizontal);
  const boxes = placeVertices(layers, links, horizontal, gap);
  const groups = placeGroups(graph, boxes);
  const occupied = [...boxes.values(), ...groups.map((placed) => placed.box)];
  const right = Math.max(...occupied.map((box) => box.x + box.w));
  const bottom = Math.max(...occupied.map((box) => box.y + box.h));
  return {
    horizontal,
    width: Math.ceil(right + SPACING.margin),
    height: Math.ceil(bottom + SPACING.margin),
    boxes,
    routes: routeEdges(graph, chains, arcs, boxes, horizontal),
    groups,
    warnings: findGroupOverlaps(graph, boxes, groups),
  };
}
