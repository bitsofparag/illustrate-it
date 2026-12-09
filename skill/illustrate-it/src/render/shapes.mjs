import { escapeXml, fixed, textWidth } from "./text.mjs";

/** @import { NodeKind } from '../kinds.mjs' */
/** @import { Box } from '../layout/place.mjs' */
/** @import { Anchor, Point, Route } from '../layout/route.mjs' */

/** @param {Box} box */
export function boxAttributes(box) {
  return `x="${fixed(box.x)}" y="${fixed(box.y)}" width="${fixed(box.w)}" height="${fixed(box.h)}"`;
}

/**
 * @param {string} classes
 * @param {number} x
 * @param {number} y
 * @param {string} text - unescaped model text.
 */
export function textMarkup(classes, x, y, text) {
  return `<text class="${classes}" x="${fixed(x)}" y="${fixed(y)}">${escapeXml(text)}</text>`;
}

/**
 * @param {string} label
 * @param {string} note
 * @returns {{ w: number, h: number }}
 */
export function measureCard(label, note) {
  const text = Math.max(textWidth(label, 14), textWidth(note, 12));
  return { w: Math.max(120, Math.ceil(text) + 46), h: note === "" ? 42 : 58 };
}

/**
 * Draws one card with a kind dot, a label, and an optional note line.
 * @param {{ label: string, note: string, kind: NodeKind }} item
 * @param {Box} box
 */
export function cardMarkup({ label, note, kind }, box) {
  const radius = kind === "actor" ? box.h / 2 : 8;
  const middle = box.y + box.h / 2;
  const [dotY, labelY] =
    note === "" ? [middle, middle + 5] : [box.y + 20, box.y + 25];
  const parts = [
    `<g class="node kind-${kind}">`,
    `<rect class="card" ${boxAttributes(box)} rx="${fixed(radius)}"/>`,
    `<circle class="dot" cx="${fixed(box.x + 16)}" cy="${fixed(dotY)}" r="4"/>`,
    textMarkup("label", box.x + 30, labelY, label),
    note === "" ? "" : textMarkup("note", box.x + 30, box.y + 43, note),
  ];
  return `${parts.join("")}</g>`;
}

/** @param {Point} point */
function at(point) {
  return `${fixed(point.x)} ${fixed(point.y)}`;
}

/**
 * Returns path data. A loop is one cubic curve. Each other segment leaves and enters along the rank axis.
 * @param {Route} route
 * @param {boolean} horizontal
 * @returns {string}
 */
export function routePath({ points, loop }, horizontal) {
  const [first, ...rest] = points;
  if (first === undefined) return "";
  if (loop) return `M${at(first)}C${rest.map(at).join(" ")}`;
  let data = `M${at(first)}`;
  let from = first;
  for (const to of rest) {
    const middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
    const [c1, c2] = horizontal
      ? [
          { x: middle.x, y: from.y },
          { x: middle.x, y: to.y },
        ]
      : [
          { x: from.x, y: middle.y },
          { x: to.x, y: middle.y },
        ];
    data += `C${at(c1)} ${at(c2)} ${at(to)}`;
    from = to;
  }
  return data;
}

/**
 * @param {string} data - path data.
 * @param {boolean} dashed
 * @param {string} start - a marker id from the SVG defs, or "" for no marker.
 * @param {string} end - a marker id from the SVG defs, or "" for no marker.
 */
export function lineMarkup(data, dashed, start, end) {
  const classes = dashed ? "edge dashed" : "edge";
  const markers =
    (start === "" ? "" : ` marker-start="url(#${start})"`) +
    (end === "" ? "" : ` marker-end="url(#${end})"`);
  return `<path class="${classes}" d="${data}"${markers}/>`;
}

/**
 * @param {string} text
 * @param {Point} point
 * @param {Anchor} anchor
 */
export function edgeLabelMarkup(text, point, anchor) {
  if (text === "") return "";
  const classes =
    anchor === "middle" ? "edge-label" : `edge-label anchor-${anchor}`;
  return textMarkup(classes, point.x, point.y, text);
}
