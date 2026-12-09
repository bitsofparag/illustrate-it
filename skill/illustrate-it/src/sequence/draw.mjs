import { usedKinds } from "../kinds.mjs";
import { need } from "../layout/graph.mjs";
import { SPACING } from "../layout/place.mjs";
import {
  cardMarkup,
  edgeLabelMarkup,
  lineMarkup,
  measureCard,
} from "../render/shapes.mjs";
import { fixed, textWidth } from "../render/text.mjs";

/** @import { Drawing } from '../render/svg.mjs' */
/** @import { Message, Sequence } from './validate.mjs' */

const HEAD = 42;
const COLUMN_GAP = 48;
const STEP = 40;
const SELF = Object.freeze({ out: 28, drop: 20, step: 56 });

/**
 * Returns the x position of each lifeline and the right edge of the content.
 * Two lifelines are far enough apart for the label of each message between them.
 * @param {Sequence} sequence
 * @returns {{ centers: Map<string, number>, right: number }}
 */
function placeColumns(sequence) {
  const order = new Map(
    sequence.participants.map((item, index) => [item.id, index]),
  );
  const spans = sequence.messages.map((message) => {
    const [a, b] = [need(order, message.from), need(order, message.to)];
    const width = Math.ceil(textWidth(message.label, 11.5));
    return a === b
      ? { low: a, high: a + 1, room: SELF.out + width + 24 }
      : { low: Math.min(a, b), high: Math.max(a, b), room: width + 36 };
  });
  /** @type {number[]} */
  const xs = [];
  /** @param {number} column */
  const reach = (column) => {
    const ending = spans.filter((span) => span.high === column);
    return Math.max(
      0,
      ...ending.map((span) => (xs[span.low] ?? 0) + span.room),
    );
  };
  let edge = SPACING.margin - COLUMN_GAP;
  /** @type {Map<string, number>} */
  const centers = new Map();
  for (const participant of sequence.participants) {
    const half = measureCard(participant.label, "").w / 2;
    const x = Math.max(edge + COLUMN_GAP + half, reach(xs.length));
    xs.push(x);
    centers.set(participant.id, x);
    edge = x + half;
  }
  return { centers, right: Math.max(edge, reach(xs.length)) };
}

/**
 * Draws one horizontal arrow. A message to the same participant leaves and returns on the right side.
 * @param {Message} message
 * @param {number} from
 * @param {number} to
 * @param {number} y
 */
function messageMarkup(message, from, to, y) {
  if (message.from === message.to) {
    const data = `M${fixed(from)} ${fixed(y)}H${fixed(from + SELF.out)}V${fixed(y + SELF.drop)}H${fixed(from)}`;
    const label = { x: from + SELF.out + 8, y: y + SELF.drop / 2 + 4 };
    return {
      path: lineMarkup(data, message.dashed, "", "arrow"),
      label: edgeLabelMarkup(message.label, label, "start"),
    };
  }
  const data = `M${fixed(from)} ${fixed(y)}H${fixed(to)}`;
  const label = { x: (from + to) / 2, y: y - 7 };
  return {
    path: lineMarkup(data, message.dashed, "", "arrow"),
    label: edgeLabelMarkup(message.label, label, "middle"),
  };
}

/**
 * @param {Sequence} sequence
 * @returns {Drawing}
 */
export function drawSequence(sequence) {
  const { centers, right } = placeColumns(sequence);
  const top = SPACING.margin;
  let y = top + HEAD + 36;
  const arrows = sequence.messages.map((message) => {
    const row = y;
    y += message.from === message.to ? SELF.step : STEP;
    return messageMarkup(
      message,
      need(centers, message.from),
      need(centers, message.to),
      row,
    );
  });
  const end = y - 8;
  const lifelines = sequence.participants.map((participant) => {
    const x = fixed(need(centers, participant.id));
    return `<path class="lifeline" d="M${x} ${fixed(top + HEAD)}V${fixed(end)}"/>`;
  });
  const cards = sequence.participants.map((participant) => {
    const { w } = measureCard(participant.label, "");
    const box = {
      x: need(centers, participant.id) - w / 2,
      y: top,
      w,
      h: HEAD,
    };
    return cardMarkup({ ...participant, note: "" }, box);
  });
  const body = [
    ...lifelines,
    ...arrows.map((arrow) => arrow.path),
    ...arrows.map((arrow) => arrow.label),
    ...cards,
  ];
  return {
    title: sequence.title,
    width: Math.ceil(right + SPACING.margin),
    height: Math.ceil(end + SPACING.margin),
    body: body.join("\n"),
    kinds: usedKinds(sequence.participants),
    summary: {
      participants: sequence.participants.length,
      messages: sequence.messages.length,
    },
    warnings: [],
  };
}
