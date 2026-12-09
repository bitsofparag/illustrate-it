import { need } from "../layout/graph.mjs";
import { layoutGraph } from "../layout/layout.mjs";
import { loopWidth, pairRoutes } from "../layout/route.mjs";
import {
  boxAttributes,
  edgeLabelMarkup,
  lineMarkup,
  routePath,
  textMarkup,
} from "../render/shapes.mjs";
import { fixed, textWidth } from "../render/text.mjs";

/** @import { GraphNode } from '../layout/graph.mjs' */
/** @import { Box } from '../layout/place.mjs' */
/** @import { Drawing } from '../render/svg.mjs' */
/** @import { Entity, Erd, Relation } from './validate.mjs' */

const HEAD = 34;
const ROW = 24;
const PAD = 14;
const KEY_TEXT = Object.freeze({
  none: "",
  pk: "PK",
  fk: "FK",
  "pk+fk": "PK FK",
  unique: "UQ",
});
// The marker at the from end and the marker at the to end of each relation kind.
const ENDS = Object.freeze({
  "one-to-one": { start: "one", end: "one" },
  "one-to-many": { start: "one", end: "many" },
  "many-to-one": { start: "many", end: "one" },
  "many-to-many": { start: "many", end: "many" },
});

/**
 * @param {string[]} texts
 * @param {number} fontSize
 */
function widest(texts, fontSize) {
  return Math.ceil(
    Math.max(0, ...texts.map((text) => textWidth(text, fontSize))),
  );
}

/**
 * Returns the width of the key column. The width is 0 when no field of the entity has a key.
 * @param {Entity} entity
 */
function keyColumn(entity) {
  const width = widest(
    entity.fields.map((field) => KEY_TEXT[field.key]),
    11.5,
  );
  return width === 0 ? 0 : width + 10;
}

/**
 * @param {Entity} entity
 * @param {Relation[]} relations
 * @returns {GraphNode}
 */
function sizeEntity(entity, relations) {
  const names = widest(
    entity.fields.map((field) => field.name),
    13,
  );
  const types = widest(
    entity.fields.map((field) => field.type),
    12,
  );
  const row = keyColumn(entity) + names + (types === 0 ? 0 : types + 20);
  const head = widest([entity.label], 14);
  const w = Math.max(
    150,
    Math.max(row, head) + 2 * PAD,
    loopWidth(entity.id, relations),
  );
  const rows = entity.fields.length;
  return {
    id: entity.id,
    group: "",
    w,
    h: HEAD + rows * ROW + (rows > 0 ? 8 : 0),
  };
}

/**
 * Draws one table: the entity label, a rule, and one row per field.
 * @param {Entity} entity
 * @param {Box} box
 */
function entityMarkup(entity, box) {
  const left = box.x + PAD;
  const nameX = left + keyColumn(entity);
  const rows = entity.fields.flatMap((field, index) => {
    const y = box.y + HEAD + 20 + index * ROW;
    return [
      KEY_TEXT[field.key] === ""
        ? ""
        : textMarkup("key", left, y - 1, KEY_TEXT[field.key]),
      textMarkup("field", nameX, y, field.name),
      field.type === ""
        ? ""
        : textMarkup("type", box.x + box.w - PAD, y, field.type),
    ];
  });
  const ruleY = fixed(box.y + HEAD);
  const parts = [
    '<g class="entity">',
    `<rect class="card" ${boxAttributes(box)} rx="8"/>`,
    textMarkup("label", left, box.y + 22, entity.label),
    rows.length === 0
      ? ""
      : `<path class="rule" d="M${fixed(box.x)} ${ruleY}H${fixed(box.x + box.w)}"/>`,
    ...rows,
  ];
  return `${parts.join("")}</g>`;
}

/**
 * @param {Erd} erd
 * @returns {Drawing}
 */
export function drawErd(erd) {
  const nodes = erd.entities.map((entity) => sizeEntity(entity, erd.relations));
  const layout = layoutGraph({
    direction: "right",
    groups: [],
    nodes,
    edges: erd.relations,
  });
  const lines = pairRoutes(erd.relations, layout.routes).map(
    ({ edge, route }) => {
      const { start, end } = ENDS[edge.kind];
      return {
        path: lineMarkup(routePath(route, true), false, start, end),
        label: edgeLabelMarkup(edge.label, route.label, route.anchor),
      };
    },
  );
  const body = [
    ...lines.map((line) => line.path),
    ...erd.entities.map((entity) =>
      entityMarkup(entity, need(layout.boxes, entity.id)),
    ),
    ...lines.map((line) => line.label),
  ];
  const fields = erd.entities.reduce(
    (sum, entity) => sum + entity.fields.length,
    0,
  );
  return {
    title: erd.title,
    width: layout.width,
    height: layout.height,
    body: body.filter((line) => line !== "").join("\n"),
    kinds: [],
    summary: {
      entities: erd.entities.length,
      fields,
      relations: erd.relations.length,
    },
    warnings: [],
  };
}
