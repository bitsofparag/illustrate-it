import { escapeXml, fixed } from "./text.mjs";
import { standaloneCss } from "./theme.mjs";

/** @import { Flow } from '../flow/validate.mjs' */
/** @import { Layout, PlacedNode, PlacedEdge, PlacedGroup, Point } from '../layout/layout.mjs' */

const ARROW =
  '<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" ' +
  'orient="auto-start-reverse"><path class="arrowhead" d="M0 0L10 5L0 10z"/></marker></defs>';

/**
 * Builds a path of cubic segments. Each segment leaves and enters along the rank axis.
 * @param {Point[]} points
 * @param {boolean} horizontal
 * @returns {string}
 */
function pathData(points, horizontal) {
  const [first, ...rest] = points;
  if (first === undefined) return "";
  let data = `M${fixed(first.x)} ${fixed(first.y)}`;
  let from = first;
  for (const to of rest) {
    const [midX, midY] = [(from.x + to.x) / 2, (from.y + to.y) / 2];
    const [c1, c2] = horizontal
      ? [`${fixed(midX)} ${fixed(from.y)}`, `${fixed(midX)} ${fixed(to.y)}`]
      : [`${fixed(from.x)} ${fixed(midY)}`, `${fixed(to.x)} ${fixed(midY)}`];
    data += `C${c1} ${c2} ${fixed(to.x)} ${fixed(to.y)}`;
    from = to;
  }
  return data;
}

/** @param {PlacedGroup} placed */
function groupMarkup({ group, box }) {
  const rect = `<rect class="zone" x="${fixed(box.x)}" y="${fixed(box.y)}" width="${fixed(box.w)}" height="${fixed(box.h)}" rx="12"/>`;
  const label = `<text class="zone-label" x="${fixed(box.x + 14)}" y="${fixed(box.y + 18)}">${escapeXml(group.label)}</text>`;
  return rect + label;
}

/**
 * @param {PlacedEdge} placed
 * @param {boolean} horizontal
 */
function edgeMarkup({ edge, points }, horizontal) {
  const classes = edge.dashed ? "edge dashed" : "edge";
  return `<path class="${classes}" d="${pathData(points, horizontal)}" marker-end="url(#arrow)"/>`;
}

/** @param {PlacedEdge} placed */
function edgeLabelMarkup({ edge, label }) {
  if (edge.label === "") return "";
  return `<text class="edge-label" x="${fixed(label.x)}" y="${fixed(label.y - 5)}">${escapeXml(edge.label)}</text>`;
}

/** @param {PlacedNode} placed */
function nodeMarkup({ node, box }) {
  const radius = node.kind === "actor" ? box.h / 2 : 8;
  const middle = box.y + box.h / 2;
  const labelY = node.note === "" ? middle + 5 : box.y + 25;
  const parts = [
    `<g class="node kind-${node.kind}">`,
    `<rect class="card" x="${fixed(box.x)}" y="${fixed(box.y)}" width="${fixed(box.w)}" height="${fixed(box.h)}" rx="${fixed(radius)}"/>`,
    `<circle class="dot" cx="${fixed(box.x + 16)}" cy="${fixed(node.note === "" ? middle : box.y + 20)}" r="4"/>`,
    `<text class="label" x="${fixed(box.x + 30)}" y="${fixed(labelY)}">${escapeXml(node.label)}</text>`,
  ];
  if (node.note !== "") {
    parts.push(
      `<text class="note" x="${fixed(box.x + 30)}" y="${fixed(box.y + 43)}">${escapeXml(node.note)}</text>`,
    );
  }
  return `${parts.join("")}</g>`;
}

/**
 * Returns SVG markup. Every string from the Flow passes through escapeXml before it enters the markup.
 * @param {Flow} flow
 * @param {Layout} layout
 * @param {boolean} standalone - true adds the XML namespace and an embedded style element.
 * @returns {string}
 */
export function renderSvg(flow, layout, standalone) {
  const size = `viewBox="0 0 ${layout.width} ${layout.height}" width="${layout.width}" height="${layout.height}"`;
  const namespace = standalone ? ' xmlns="http://www.w3.org/2000/svg"' : "";
  return [
    `<svg class="diagram"${namespace} ${size} role="img" aria-labelledby="diagram-title">`,
    `<title id="diagram-title">${escapeXml(flow.title)}</title>`,
    standalone ? `<style>${standaloneCss()}</style>` : "",
    ARROW,
    '<rect class="paper" width="100%" height="100%"/>',
    ...layout.groups.map(groupMarkup),
    ...layout.edges.map((placed) => edgeMarkup(placed, layout.horizontal)),
    ...layout.nodes.map(nodeMarkup),
    ...layout.edges.map(edgeLabelMarkup),
    "</svg>",
  ]
    .filter((line) => line !== "")
    .join("\n");
}
