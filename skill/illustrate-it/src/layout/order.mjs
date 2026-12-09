import { need } from "./graph.mjs";

/** @import { Vertex, Links } from './graph.mjs' */

const SWEEPS = 6;

/** @param {number[]} values */
export function mean(values) {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/**
 * Sorts one layer by track, then by the mean position of each vertex's neighbors in the adjacent layer.
 * @param {Vertex[]} layer
 * @param {Map<string, string[]>} near
 * @param {Map<string, number>} position
 */
function sortByNeighbors(layer, near, position) {
  /** @type {Map<string, number>} */
  const weight = new Map();
  layer.forEach((vertex, index) => {
    const keys = near.get(vertex.key) ?? [];
    weight.set(
      vertex.key,
      keys.length > 0 ? mean(keys.map((key) => need(position, key))) : index,
    );
  });
  layer.sort(
    (a, b) => a.track - b.track || need(weight, a.key) - need(weight, b.key),
  );
  layer.forEach((vertex, index) => position.set(vertex.key, index));
}

/**
 * Reorders each layer in place. Fewer edge crossings result when neighbors hold similar positions.
 * @param {Vertex[][]} layers
 * @param {Links} links
 */
export function orderLayers(layers, links) {
  /** @type {Map<string, number>} */
  const position = new Map();
  for (const layer of layers) {
    layer.sort((a, b) => a.track - b.track);
    layer.forEach((vertex, index) => position.set(vertex.key, index));
  }
  for (let sweep = 0; sweep < SWEEPS; sweep += 1) {
    const forward = sweep % 2 === 0;
    const sequence = forward ? layers.slice(1) : layers.slice(0, -1).reverse();
    for (const layer of sequence)
      sortByNeighbors(layer, forward ? links.before : links.after, position);
  }
}
