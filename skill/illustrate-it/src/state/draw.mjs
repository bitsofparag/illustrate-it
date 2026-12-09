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
import { findStateWarnings } from "./check.mjs";

/** @import { GraphNode } from '../layout/graph.mjs' */
/** @import { Box } from '../layout/place.mjs' */
/** @import { Drawing } from '../render/svg.mjs' */
/** @import { State, StateMachine } from './validate.mjs' */

// readId accepts no id that starts with "*", so no state has this id.
const START = "*";
const START_SIZE = 16;
const RING_INSET = 4;

/**
 * @param {State} state
 * @param {StateMachine} machine
 * @returns {GraphNode}
 */
function sizeState(state, machine) {
  const text = Math.max(textWidth(state.label, 14), textWidth(state.note, 12));
  const loops = loopWidth(state.id, machine.transitions);
  const w = Math.max(96, Math.ceil(text) + 36, loops);
  return { id: state.id, group: "", w, h: state.note === "" ? 42 : 58 };
}

/**
 * Draws a rounded rectangle. A final state has a second rectangle inside the first.
 * @param {State} state
 * @param {Box} box
 */
function stateMarkup(state, box) {
  const center = box.x + box.w / 2;
  const labelY = state.note === "" ? box.y + box.h / 2 + 5 : box.y + 25;
  const ring = {
    x: box.x + RING_INSET,
    y: box.y + RING_INSET,
    w: box.w - 2 * RING_INSET,
    h: box.h - 2 * RING_INSET,
  };
  const parts = [
    '<g class="state">',
    `<rect class="card" ${boxAttributes(box)} rx="14"/>`,
    state.final ? `<rect class="ring" ${boxAttributes(ring)} rx="10"/>` : "",
    textMarkup("label centered", center, labelY, state.label),
    state.note === ""
      ? ""
      : textMarkup("note centered", center, box.y + 43, state.note),
  ];
  return `${parts.join("")}</g>`;
}

/** @param {Box} box */
function startMarkup(box) {
  const [cx, cy] = [box.x + box.w / 2, box.y + box.h / 2];
  return `<circle class="start-dot" cx="${fixed(cx)}" cy="${fixed(cy)}" r="${fixed(box.w / 2 - 1)}"/>`;
}

/**
 * @param {StateMachine} machine
 * @returns {Drawing}
 */
export function drawState(machine) {
  const dot = { id: START, group: "", w: START_SIZE, h: START_SIZE };
  const entry = { from: START, to: machine.start, label: "" };
  const edges = [entry, ...machine.transitions];
  const nodes = [
    dot,
    ...machine.states.map((state) => sizeState(state, machine)),
  ];
  const layout = layoutGraph({ direction: "right", groups: [], nodes, edges });
  const lines = pairRoutes(edges, layout.routes).map(({ edge, route }) => ({
    path: lineMarkup(routePath(route, true), false, "", "arrow"),
    label: edgeLabelMarkup(edge.label, route.label, route.anchor),
  }));
  const body = [
    ...lines.map((line) => line.path),
    startMarkup(need(layout.boxes, START)),
    ...machine.states.map((state) =>
      stateMarkup(state, need(layout.boxes, state.id)),
    ),
    ...lines.map((line) => line.label),
  ];
  return {
    title: machine.title,
    width: layout.width,
    height: layout.height,
    body: body.filter((line) => line !== "").join("\n"),
    kinds: [],
    summary: {
      states: machine.states.length,
      transitions: machine.transitions.length,
    },
    warnings: findStateWarnings(machine),
  };
}
