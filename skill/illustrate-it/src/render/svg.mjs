import { escapeXml } from "./text.mjs";
import { standaloneCss } from "./theme.mjs";

/** @import { NodeKind } from '../kinds.mjs' */
/** @import { Problem } from '../result.mjs' */

/**
 * A Drawing is the output of one diagram type.
 * body holds SVG markup. Every model string in body has passed through escapeXml.
 * @typedef {{ title: string, width: number, height: number, body: string, kinds: NodeKind[], summary: Record<string, number>, warnings: Problem[] }} Drawing
 */

/**
 * @param {string} id
 * @param {number} size
 * @param {string} shape
 */
function marker(id, size, shape) {
  const frame = `viewBox="0 0 ${size} ${size}" refX="${size - 1}" refY="${size / 2}"`;
  return `<marker id="${id}" ${frame} markerWidth="${size}" markerHeight="${size}" markerUnits="userSpaceOnUse" orient="auto-start-reverse">${shape}</marker>`;
}

// "one" and "many" are the crow's foot marks of an entity relationship diagram.
const DEFS = [
  "<defs>",
  marker("arrow", 10, '<path class="arrowhead" d="M0 0L10 5L0 10z"/>'),
  marker("one", 18, '<path class="tick" d="M7 2V16"/>'),
  marker("many", 18, '<path class="tick" d="M4 9L17 2M4 9L17 16"/>'),
  "</defs>",
].join("");

/**
 * Wraps the body of a Drawing in an svg element.
 * @param {Drawing} drawing
 * @param {boolean} standalone - true adds the XML namespace and an embedded style element.
 * @returns {string}
 */
export function renderSvg(drawing, standalone) {
  const { width, height } = drawing;
  const size = `viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"`;
  const namespace = standalone ? ' xmlns="http://www.w3.org/2000/svg"' : "";
  return [
    `<svg class="diagram"${namespace} ${size} role="img" aria-labelledby="diagram-title">`,
    `<title id="diagram-title">${escapeXml(drawing.title)}</title>`,
    standalone ? `<style>${standaloneCss()}</style>` : "",
    DEFS,
    '<rect class="paper" width="100%" height="100%"/>',
    drawing.body,
    "</svg>",
  ]
    .filter((line) => line !== "")
    .join("\n");
}
