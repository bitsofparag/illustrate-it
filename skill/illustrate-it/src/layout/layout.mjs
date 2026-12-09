import { problem } from "../result.mjs";
import { textWidth } from "../render/text.mjs";
import { buildLayers, linkNeighbors, need } from "./graph.mjs";
import { orderLayers } from "./order.mjs";
import { placeLabels } from "./labels.mjs";
import { SPACING, intersects, placeVertices } from "./place.mjs";
import { loopSideRoom, loopWidth, routeEdges } from "./route.mjs";
import { assignTracks } from "./tracks.mjs";

/** @import { Problem } from '../result.mjs' */
/** @import { Graph, GraphGroup, GraphNode } from './graph.mjs' */
/** @import { Box } from './place.mjs' */
/** @import { Scene } from './labels.mjs' */
/** @import { Route } from './route.mjs' */

/**
 * boxes holds one Box per node id. routes holds one Route per edge, in the order of graph.edges.
 * @typedef {{ group: GraphGroup, box: Box }} PlacedGroup
 * @typedef {{ horizontal: boolean, width: number, height: number, boxes: Map<string, Box>, routes: Route[], groups: PlacedGroup[], warnings: Problem[] }} Layout
 */

const GROUP_PAD = 18;
const GROUP_HEAD = 22;

/** @param {GraphGroup} group */
function groupLabelWidth(group) {
  return Math.ceil(textWidth(group.label, 11) * 1.15) + 28;
}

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
    const w = Math.max(right - x, groupLabelWidth(group));
    const box = { x, y, w, h: bottom - y };
    return [{ group, box }];
  });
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
 * Returns each node with the width that the layout places. A loop label needs room.
 * When ranks run right, the label ends above the node, so the node gets wider.
 * When ranks run down, the label is beside the node, so the placed width holds free room on both sides.
 * @param {Graph} graph
 * @param {boolean} horizontal
 * @returns {GraphNode[]}
 */
function reserveLoopRoom(graph, horizontal) {
  return graph.nodes.map((node) => {
    const w = horizontal
      ? Math.max(node.w, loopWidth(node.id, graph.edges))
      : node.w + 2 * loopSideRoom(node.id, graph.edges);
    return { ...node, w };
  });
}

/**
 * Removes the free room of reserveLoopRoom. Each box keeps its center and gets the width of its node.
 * @param {Graph} graph
 * @param {Map<string, Box>} boxes
 */
function trimLoopRoom(graph, boxes) {
  for (const node of graph.nodes) {
    const box = need(boxes, node.id);
    boxes.set(node.id, { ...box, x: box.x + (box.w - node.w) / 2, w: node.w });
  }
}

/**
 * @param {Graph} graph
 * @param {Map<string, Box>} boxes
 * @param {PlacedGroup[]} groups
 * @param {{ width: number, height: number }} canvas
 * @returns {Scene}
 */
function describeScene(graph, boxes, groups, canvas) {
  const headers = groups.map(({ group, box }) => ({
    x: box.x,
    y: box.y,
    w: groupLabelWidth(group),
    h: GROUP_HEAD,
  }));
  const nodes = graph.nodes.map((node) => need(boxes, node.id));
  return { boxes: nodes, headers, ...canvas };
}

/**
 * @param {Graph} input
 * @returns {Layout}
 */
export function layoutGraph(input) {
  const horizontal = input.direction === "right";
  const graph = { ...input, nodes: reserveLoopRoom(input, horizontal) };
  const { layers, chains, arcs } = buildLayers(graph);
  const links = linkNeighbors(chains);
  assignTracks(graph, layers, chains);
  orderLayers(layers, links);
  const boxes = placeVertices(
    layers,
    links,
    horizontal,
    rankGap(graph, horizontal),
  );
  const placed = [...boxes.values()];
  if (!horizontal) trimLoopRoom(input, boxes);
  const groups = placeGroups(graph, boxes);
  const occupied = [...placed, ...groups.map((group) => group.box)];
  const canvas = {
    width: Math.ceil(
      Math.max(...occupied.map((box) => box.x + box.w)) + SPACING.margin,
    ),
    height: Math.ceil(
      Math.max(...occupied.map((box) => box.y + box.h)) + SPACING.margin,
    ),
  };
  const traces = routeEdges(graph, chains, arcs, boxes, horizontal);
  const scene = describeScene(graph, boxes, groups, canvas);
  return {
    horizontal,
    ...canvas,
    boxes,
    routes: placeLabels(graph.edges, traces, scene, horizontal),
    groups,
    warnings: findGroupOverlaps(graph, boxes, groups),
  };
}
