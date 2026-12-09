import { usedKinds } from "../kinds.mjs";
import { need } from "../layout/graph.mjs";
import { layoutGraph } from "../layout/layout.mjs";
import { pairRoutes } from "../layout/route.mjs";
import {
  boxAttributes,
  cardMarkup,
  edgeLabelMarkup,
  lineMarkup,
  measureCard,
  routePath,
  textMarkup,
} from "../render/shapes.mjs";

/** @import { PlacedGroup } from '../layout/layout.mjs' */
/** @import { Drawing } from '../render/svg.mjs' */
/** @import { Flow } from './validate.mjs' */

/** @param {PlacedGroup} placed */
function groupMarkup({ group, box }) {
  const rect = `<rect class="zone" ${boxAttributes(box)} rx="12"/>`;
  return rect + textMarkup("zone-label", box.x + 14, box.y + 18, group.label);
}

/**
 * @param {Flow} flow
 * @returns {Drawing}
 */
export function drawFlow(flow) {
  const nodes = flow.nodes.map((node) => ({
    id: node.id,
    group: node.group,
    ...measureCard(node.label, node.note),
  }));
  const layout = layoutGraph({ ...flow, nodes });
  const { horizontal, routes } = layout;
  const lines = pairRoutes(flow.edges, routes).map(({ edge, route }) => ({
    path: lineMarkup(routePath(route, horizontal), edge.dashed, "", "arrow"),
    label: edgeLabelMarkup(edge.label, route.label, route.anchor),
  }));
  const body = [
    ...layout.groups.map(groupMarkup),
    ...lines.map((line) => line.path),
    ...flow.nodes.map((node) => cardMarkup(node, need(layout.boxes, node.id))),
    ...lines.map((line) => line.label),
  ];
  return {
    title: flow.title,
    width: layout.width,
    height: layout.height,
    body: body.filter((line) => line !== "").join("\n"),
    kinds: usedKinds(flow.nodes),
    summary: {
      nodes: flow.nodes.length,
      edges: flow.edges.length,
      groups: flow.groups.length,
    },
    warnings: layout.warnings,
  };
}
