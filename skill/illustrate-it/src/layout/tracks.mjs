/** @import { Flow } from '../flow/validate.mjs' */
/** @import { Vertex } from './graph.mjs' */

/** @typedef {{ low: number, high: number }} Span */

/**
 * @param {Vertex[][]} layers
 * @returns {Map<string, Span>}
 */
function measureGroupSpans(layers) {
  /** @type {Map<string, Span>} */
  const spans = new Map();
  for (const vertex of layers.flat()) {
    const group = vertex.node?.group ?? "";
    if (group === "") continue;
    const span = spans.get(group) ?? { low: vertex.rank, high: vertex.rank };
    spans.set(group, {
      low: Math.min(span.low, vertex.rank),
      high: Math.max(span.high, vertex.rank),
    });
  }
  return spans;
}

/**
 * @param {Span[][]} taken
 * @param {Span} span
 * @returns {number}
 */
function firstFreeTrack(taken, span) {
  let track = 0;
  while (
    (taken[track] ?? []).some(
      (other) => other.low <= span.high && span.low <= other.high,
    )
  )
    track += 1;
  return track;
}

/**
 * Sets vertex.track. Two groups whose rank spans overlap receive different tracks.
 * A vertex without a group receives the first track in which no group spans its rank.
 * Group rectangles in one track do not share a rank, so no rectangle covers a non-member node.
 * An edge carrier receives the track of the node at the end of its chain.
 * @param {Flow} flow
 * @param {Vertex[][]} layers
 * @param {Vertex[][]} chains
 */
export function assignTracks(flow, layers, chains) {
  const spans = measureGroupSpans(layers);
  /** @type {Span[][]} */
  const taken = [];
  /** @type {Map<string, number>} */
  const trackOfGroup = new Map();
  for (const group of flow.groups) {
    const span = spans.get(group.id);
    if (span === undefined) continue;
    const track = firstFreeTrack(taken, span);
    (taken[track] ??= []).push(span);
    trackOfGroup.set(group.id, track);
  }
  for (const vertex of layers.flat()) {
    const group = vertex.node?.group ?? "";
    const own = { low: vertex.rank, high: vertex.rank };
    vertex.track = trackOfGroup.get(group) ?? firstFreeTrack(taken, own);
  }
  for (const chain of chains) {
    const end = chain.at(-1);
    for (const vertex of chain)
      if (vertex.node === null && end !== undefined) vertex.track = end.track;
  }
}
