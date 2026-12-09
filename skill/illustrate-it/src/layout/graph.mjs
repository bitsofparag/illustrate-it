/**
 * The layout reads a Graph. Each diagram type converts its own model into a Graph.
 * @typedef {{ id: string, group: string, w: number, h: number }} GraphNode
 * @typedef {{ from: string, to: string, label: string }} GraphEdge
 * @typedef {{ id: string, label: string }} GraphGroup
 * @typedef {{ direction: 'right' | 'down', groups: GraphGroup[], nodes: GraphNode[], edges: GraphEdge[] }} Graph
 */

/**
 * A Vertex occupies one position in one rank. A carrier Vertex carries an edge across a rank.
 * assignTracks sets the track field. A track is one band that runs along the rank axis.
 * An Arc is one edge that connects two different nodes, oriented from the lower rank.
 * @typedef {{ key: string, rank: number, track: number, w: number, h: number, group: string, carrier: boolean }} Vertex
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
 * @param {Graph} graph
 * @returns {Map<string, T[]>}
 */
function listPerNode(graph) {
  /** @type {Map<string, T[]>} */
  const lists = new Map();
  for (const node of graph.nodes) lists.set(node.id, []);
  return lists;
}

/**
 * Returns the index of each edge that closes a cycle. Reversing these edges leaves an acyclic graph.
 * @param {Graph} graph
 * @returns {Set<number>}
 */
function findBackEdges(graph) {
  /** @type {Map<string, { to: string, index: number }[]>} */
  const outgoing = listPerNode(graph);
  graph.edges.forEach((edge, index) => {
    if (edge.from !== edge.to)
      need(outgoing, edge.from).push({ to: edge.to, index });
  });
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
  for (const node of graph.nodes) if (!state.has(node.id)) visit(node.id);
  return back;
}

/**
 * Returns one Arc per edge. An edge from a node to the same node has no Arc.
 * @param {Graph} graph
 * @returns {Arc[]}
 */
export function orientEdges(graph) {
  const back = findBackEdges(graph);
  return graph.edges.flatMap((edge, index) => {
    if (edge.from === edge.to) return [];
    const reversed = back.has(index);
    const [tail, head] = reversed ? [edge.to, edge.from] : [edge.from, edge.to];
    return [{ tail, head, index, reversed }];
  });
}

/**
 * Gives each node the length of the longest arc path that ends at it.
 * @param {Graph} graph
 * @param {Arc[]} arcs
 * @returns {Map<string, number>}
 */
export function assignRanks(graph, arcs) {
  /** @type {Map<string, string[]>} */
  const incoming = listPerNode(graph);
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
  for (const node of graph.nodes) rankOf(node.id);
  return ranks;
}

/**
 * @param {string} key
 * @param {number} rank
 * @param {{ w: number, h: number, group: string }} shape
 * @param {boolean} carrier
 * @returns {Vertex}
 */
function vertex(key, rank, shape, carrier) {
  return { key, rank, track: 0, ...shape, carrier };
}

/**
 * Returns the layers, the Arc list, and one chain of vertices per Arc.
 * @param {Graph} graph
 * @returns {{ layers: Vertex[][], chains: Vertex[][], arcs: Arc[] }}
 */
export function buildLayers(graph) {
  const arcs = orientEdges(graph);
  const ranks = assignRanks(graph, arcs);
  /** @type {Vertex[][]} */
  const layers = [];
  /** @type {Map<string, Vertex>} */
  const byId = new Map();
  /** @param {Vertex} added */
  const add = (added) => {
    (layers[added.rank] ??= []).push(added);
    return added;
  };
  for (const node of graph.nodes) {
    const { w, h, group } = node;
    byId.set(
      node.id,
      add(vertex(node.id, need(ranks, node.id), { w, h, group }, false)),
    );
  }
  const carrier = { w: CARRIER_SIZE, h: CARRIER_SIZE, group: "" };
  const chains = arcs.map((arc) => {
    const tail = need(byId, arc.tail);
    const head = need(byId, arc.head);
    const chain = [tail];
    for (let rank = tail.rank + 1; rank < head.rank; rank += 1) {
      chain.push(add(vertex(`#${arc.index}.${rank}`, rank, carrier, true)));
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
