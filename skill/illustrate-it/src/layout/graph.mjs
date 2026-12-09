/** @import { Flow, FlowNode } from '../flow/validate.mjs' */

/**
 * A Vertex occupies one position in one rank. A Vertex with node === null carries an edge across a rank.
 * assignTracks sets the track field. A track is one band that runs along the rank axis.
 * @typedef {{ key: string, rank: number, track: number, w: number, h: number, node: FlowNode | null }} Vertex
 * @typedef {{ tail: string, head: string, index: number, reversed: boolean }} Arc
 * @typedef {{ before: Map<string, string[]>, after: Map<string, string[]> }} Links
 */

const CARRIER_SIZE = 12;

/**
 * @template K, V
 * @param {Map<K, V>} map
 * @param {K} key
 * @returns {V}
 */
export function need(map, key) {
  const value = map.get(key);
  if (value === undefined)
    throw new Error(`Missing layout entry: ${String(key)}`);
  return value;
}

/**
 * @template T
 * @param {T[]} items
 * @returns {[T, T][]}
 */
export function pairs(items) {
  /** @type {[T, T][]} */
  const result = [];
  let previous = items[0];
  for (const item of items.slice(1)) {
    if (previous !== undefined) result.push([previous, item]);
    previous = item;
  }
  return result;
}

/**
 * @template T
 * @param {Flow} flow
 * @returns {Map<string, T[]>}
 */
function listPerNode(flow) {
  /** @type {Map<string, T[]>} */
  const lists = new Map();
  for (const node of flow.nodes) lists.set(node.id, []);
  return lists;
}

/**
 * Returns the index of each edge that closes a cycle. Reversing these edges leaves an acyclic graph.
 * @param {Flow} flow
 * @returns {Set<number>}
 */
function findBackEdges(flow) {
  /** @type {Map<string, { to: string, index: number }[]>} */
  const outgoing = listPerNode(flow);
  flow.edges.forEach((edge, index) =>
    need(outgoing, edge.from).push({ to: edge.to, index }),
  );
  /** @type {Map<string, 'open' | 'done'>} */
  const state = new Map();
  /** @type {Set<number>} */
  const back = new Set();
  /** @param {string} id */
  const visit = (id) => {
    state.set(id, "open");
    for (const { to, index } of need(outgoing, id)) {
      const seen = state.get(to);
      if (seen === "open") back.add(index);
      if (seen === undefined) visit(to);
    }
    state.set(id, "done");
  };
  for (const node of flow.nodes) if (!state.has(node.id)) visit(node.id);
  return back;
}

/**
 * @param {Flow} flow
 * @returns {Arc[]}
 */
export function orientEdges(flow) {
  const back = findBackEdges(flow);
  return flow.edges.map((edge, index) => {
    const reversed = back.has(index);
    return {
      tail: reversed ? edge.to : edge.from,
      head: reversed ? edge.from : edge.to,
      index,
      reversed,
    };
  });
}

/**
 * Gives each node the length of the longest arc path that ends at it.
 * @param {Flow} flow
 * @param {Arc[]} arcs
 * @returns {Map<string, number>}
 */
export function assignRanks(flow, arcs) {
  /** @type {Map<string, string[]>} */
  const incoming = listPerNode(flow);
  for (const arc of arcs) need(incoming, arc.head).push(arc.tail);
  /** @type {Map<string, number>} */
  const ranks = new Map();
  /**
   * @param {string} id
   * @returns {number}
   */
  const rankOf = (id) => {
    const known = ranks.get(id);
    if (known !== undefined) return known;
    const rank = Math.max(-1, ...need(incoming, id).map(rankOf)) + 1;
    ranks.set(id, rank);
    return rank;
  };
  for (const node of flow.nodes) rankOf(node.id);
  return ranks;
}

/**
 * @param {Flow} flow
 * @param {(node: FlowNode) => { w: number, h: number }} measure
 * @returns {{ layers: Vertex[][], chains: Vertex[][], arcs: Arc[] }}
 */
export function buildLayers(flow, measure) {
  const arcs = orientEdges(flow);
  const ranks = assignRanks(flow, arcs);
  /** @type {Vertex[][]} */
  const layers = [];
  /** @type {Map<string, Vertex>} */
  const byId = new Map();
  /** @param {Vertex} vertex */
  const add = (vertex) => {
    (layers[vertex.rank] ??= []).push(vertex);
    return vertex;
  };
  for (const node of flow.nodes) {
    byId.set(
      node.id,
      add({
        key: node.id,
        rank: need(ranks, node.id),
        track: 0,
        ...measure(node),
        node,
      }),
    );
  }
  const chains = arcs.map((arc) => {
    const tail = need(byId, arc.tail);
    const head = need(byId, arc.head);
    const chain = [tail];
    for (let rank = tail.rank + 1; rank < head.rank; rank += 1) {
      chain.push(
        add({
          key: `#${arc.index}.${rank}`,
          rank,
          track: 0,
          w: CARRIER_SIZE,
          h: CARRIER_SIZE,
          node: null,
        }),
      );
    }
    return [...chain, head];
  });
  return { layers, chains, arcs };
}

/**
 * @param {Vertex[][]} chains
 * @returns {Links}
 */
export function linkNeighbors(chains) {
  /** @type {Links} */
  const links = { before: new Map(), after: new Map() };
  /**
   * @param {Map<string, string[]>} map
   * @param {string} key
   * @param {string} value
   */
  const append = (map, key, value) =>
    map.set(key, [...(map.get(key) ?? []), value]);
  for (const chain of chains) {
    for (const [upper, lower] of pairs(chain)) {
      append(links.after, upper.key, lower.key);
      append(links.before, lower.key, upper.key);
    }
  }
  return links;
}
