/** The node kinds that flow nodes and sequence participants share. Each kind has one color. */
export const KINDS = /** @type {const} */ ([
  "service",
  "store",
  "queue",
  "actor",
  "external",
]);

/** @typedef {(typeof KINDS)[number]} NodeKind */

/**
 * Returns the kinds that the items use, in the order of KINDS.
 * @param {{ kind: NodeKind }[]} items
 * @returns {NodeKind[]}
 */
export function usedKinds(items) {
  return KINDS.filter((kind) => items.some((item) => item.kind === kind));
}
