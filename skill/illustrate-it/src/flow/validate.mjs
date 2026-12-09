import { fail, ok, problem } from "../result.mjs";
import {
  readChoice,
  readFilledList,
  readHeader,
  readId,
  readList,
  readOptionalText,
  readText,
  rejectUnknownKeys,
} from "../fields.mjs";
import { KINDS } from "../kinds.mjs";
import { checkEnds, checkReference, collectUniqueIds } from "../references.mjs";

/** @import { Fields } from '../fields.mjs' */
/** @import { NodeKind } from '../kinds.mjs' */
/** @import { Problem, Result } from '../result.mjs' */

/**
 * @typedef {{ id: string, label: string, note: string, kind: NodeKind, group: string }} FlowNode
 * @typedef {{ from: string, to: string, label: string, dashed: boolean }} FlowEdge
 * @typedef {{ id: string, label: string }} FlowGroup
 * @typedef {{ title: string, direction: 'right' | 'down', groups: FlowGroup[], nodes: FlowNode[], edges: FlowEdge[] }} Flow
 */

export const LIMITS = Object.freeze({ nodes: 200, edges: 400, groups: 30 });
const KEYS = ["direction", "groups", "nodes", "edges"];
const DIRECTIONS = /** @type {const} */ (["right", "down"]);
const LINES = /** @type {const} */ (["solid", "dashed"]);

/**
 * @param {Fields} item
 * @param {string} path
 * @param {Problem[]} problems
 * @returns {FlowGroup}
 */
function readGroup(item, path, problems) {
  rejectUnknownKeys(item, ["id", "label"], path, problems);
  return {
    id: readId(item.id, `${path}.id`, problems),
    label: readText(item.label, `${path}.label`, 40, problems),
  };
}

/**
 * @param {Fields} item
 * @param {string} path
 * @param {Problem[]} problems
 * @returns {FlowNode}
 */
function readNode(item, path, problems) {
  rejectUnknownKeys(
    item,
    ["id", "label", "note", "kind", "group"],
    path,
    problems,
  );
  return {
    id: readId(item.id, `${path}.id`, problems),
    label: readText(item.label, `${path}.label`, 48, problems),
    note: readOptionalText(item.note, `${path}.note`, 64, problems),
    kind: readChoice(item.kind, KINDS, "service", `${path}.kind`, problems),
    group:
      item.group === undefined
        ? ""
        : readId(item.group, `${path}.group`, problems),
  };
}

/**
 * @param {Fields} item
 * @param {string} path
 * @param {Problem[]} problems
 * @returns {FlowEdge}
 */
function readEdge(item, path, problems) {
  rejectUnknownKeys(item, ["from", "to", "label", "line"], path, problems);
  return {
    from: readId(item.from, `${path}.from`, problems),
    to: readId(item.to, `${path}.to`, problems),
    label: readOptionalText(item.label, `${path}.label`, 32, problems),
    dashed:
      readChoice(item.line, LINES, "solid", `${path}.line`, problems) ===
      "dashed",
  };
}

/**
 * @param {Flow} flow
 * @param {Problem[]} problems
 */
function checkReferences(flow, problems) {
  const groupIds = collectUniqueIds(flow.groups, "$.groups", problems);
  const nodeIds = collectUniqueIds(flow.nodes, "$.nodes", problems);
  flow.nodes.forEach((node, index) =>
    checkReference(node.group, groupIds, `$.nodes[${index}].group`, problems),
  );
  checkEnds(flow.edges, nodeIds, "$.edges", problems);
  flow.edges.forEach((edge, index) => {
    if (edge.from === "" || edge.from !== edge.to) return;
    const message = "An edge must connect two different nodes.";
    problems.push(problem("flow/self-edge", `$.edges[${index}]`, message));
  });
}

/**
 * Converts untrusted parsed JSON into a Flow. Every later stage reads only the returned Flow.
 * @param {Fields} input
 * @returns {Result<Flow>}
 */
export function validateFlow(input) {
  /** @type {Problem[]} */
  const problems = [];
  const { groups = [], edges = [] } = input;
  /** @type {Flow} */
  const flow = {
    title: readHeader(input, KEYS, problems),
    direction: readChoice(
      input.direction,
      DIRECTIONS,
      "right",
      "$.direction",
      problems,
    ),
    groups: readList(groups, "$.groups", LIMITS.groups, readGroup, problems),
    nodes: readFilledList(
      input.nodes,
      "$.nodes",
      LIMITS.nodes,
      readNode,
      problems,
    ),
    edges: readList(edges, "$.edges", LIMITS.edges, readEdge, problems),
  };
  checkReferences(flow, problems);
  return problems.length > 0 ? fail("VALIDATION_ERROR", problems) : ok(flow);
}
