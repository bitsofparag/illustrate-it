import { textWidth } from "../render/text.mjs";
import { need } from "./graph.mjs";
import { mean } from "./order.mjs";

/** @import { FlowNode } from '../flow/validate.mjs' */
/** @import { Vertex, Links } from './graph.mjs' */

/** @typedef {{ x: number, y: number, w: number, h: number }} Box */
/** @typedef {{ start: number, size: number, low: number, high: number }} Slot */

export const SPACING = Object.freeze({
  rank: 56,
  lane: 26,
  track: 72,
  margin: 56,
});
const RELAX_PASSES = 8;

/**
 * @param {FlowNode} node
 * @returns {{ w: number, h: number }}
 */
export function measureNode(node) {
  const text = Math.max(textWidth(node.label, 14), textWidth(node.note, 12));
  return {
    w: Math.max(120, Math.ceil(text) + 46),
    h: node.note === "" ? 42 : 58,
  };
}

/**
 * Returns the start offset of each track. A track is as large as its largest stack in one layer.
 * @param {Vertex[][]} layers
 * @param {(vertex: Vertex) => number} extent
 * @returns {{ start: number, size: number }[]}
 */
function measureTracks(layers, extent) {
  /** @type {number[]} */
  const sizes = [];
  for (const layer of layers) {
    /** @type {number[]} */
    const stacks = [];
    for (const vertex of layer) {
      const before = stacks[vertex.track];
      stacks[vertex.track] =
        before === undefined
          ? extent(vertex)
          : before + SPACING.lane + extent(vertex);
    }
    stacks.forEach(
      (stack, track) => (sizes[track] = Math.max(sizes[track] ?? 0, stack)),
    );
  }
  let start = 0;
  return Array.from(sizes, (size = 0) => {
    const track = { start, size };
    start += size + SPACING.track;
    return track;
  });
}

/**
 * Stacks each layer inside its tracks. Each Slot records the range that later moves must stay in.
 * @param {Vertex[][]} layers
 * @param {(vertex: Vertex) => number} extent
 * @returns {Map<string, Slot>}
 */
function stackLayers(layers, extent) {
  const tracks = measureTracks(layers, extent);
  /** @type {Map<string, Slot>} */
  const slots = new Map();
  for (const layer of layers) {
    /** @type {number[]} */
    const used = [];
    for (const vertex of layer) {
      const track = tracks[vertex.track] ?? { start: 0, size: 0 };
      const offset = used[vertex.track] ?? 0;
      const size = extent(vertex);
      slots.set(vertex.key, {
        start: track.start + offset,
        size,
        low: track.start + offset,
        high: 0,
      });
      used[vertex.track] = offset + size + SPACING.lane;
    }
    for (const vertex of layer) {
      const track = tracks[vertex.track] ?? { start: 0, size: 0 };
      const slot = need(slots, vertex.key);
      const after =
        (used[vertex.track] ?? 0) - (slot.start - track.start) - SPACING.lane;
      slot.high = track.start + track.size - after;
    }
  }
  return slots;
}

/**
 * Moves each vertex toward the mean center of its neighbors. Layer order, lane gap, and track stay fixed.
 * @param {Vertex[][]} layers
 * @param {Links} links
 * @param {Map<string, Slot>} slots
 */
function relax(layers, links, slots) {
  /** @param {string} key */
  const center = (key) => need(slots, key).start + need(slots, key).size / 2;
  for (let pass = 0; pass < RELAX_PASSES; pass += 1) {
    const forward = pass % 2 === 0;
    const near = forward ? links.before : links.after;
    const sequence = forward ? layers.slice(1) : layers.slice(0, -1).reverse();
    for (const layer of sequence) {
      let floor = -Infinity;
      for (const vertex of layer) {
        const slot = need(slots, vertex.key);
        const keys = near.get(vertex.key) ?? [];
        const wanted =
          keys.length > 0 ? mean(keys.map(center)) - slot.size / 2 : slot.start;
        slot.start = Math.min(Math.max(wanted, floor, slot.low), slot.high);
        floor = slot.start + slot.size + SPACING.lane;
      }
    }
  }
}

/**
 * Computes one Box per vertex. Ranks advance along x when horizontal is true, and along y otherwise.
 * @param {Vertex[][]} layers
 * @param {Links} links
 * @param {boolean} horizontal
 * @param {number} rankGap
 * @returns {Map<string, Box>}
 */
export function placeVertices(layers, links, horizontal, rankGap) {
  const slots = stackLayers(layers, (vertex) =>
    horizontal ? vertex.h : vertex.w,
  );
  relax(layers, links, slots);
  /** @type {Map<string, Box>} */
  const boxes = new Map();
  let along = SPACING.margin;
  for (const layer of layers) {
    const thickness = Math.max(
      ...layer.map((vertex) => (horizontal ? vertex.w : vertex.h)),
    );
    for (const vertex of layer) {
      const inset = (thickness - (horizontal ? vertex.w : vertex.h)) / 2;
      const across = need(slots, vertex.key).start + SPACING.margin;
      const [x, y] = horizontal
        ? [along + inset, across]
        : [across, along + inset];
      boxes.set(vertex.key, { x, y, w: vertex.w, h: vertex.h });
    }
    along += thickness + rankGap;
  }
  return boxes;
}
