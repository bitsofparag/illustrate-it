import { fail, ok, problem } from "../result.mjs";
import {
  isRecord,
  readChoice,
  readId,
  readList,
  readOptionalText,
  readText,
  rejectUnknownKeys,
} from "./fields.mjs";

/** @import { Problem, Result } from '../result.mjs' */
/** @import { Fields } from './fields.mjs' */

/**
 * @typedef {'service' | 'store' | 'queue' | 'actor' | 'external'} NodeKind
 * @typedef {{ id: string, label: string, note: string, kind: NodeKind, group: string }} FlowNode
 * @typedef {{ from: string, to: string, label: string, dashed: boolean }} FlowEdge
 * @typedef {{ id: string, label: string }} FlowGroup
 * @typedef {{ title: string, direction: 'right' | 'down', groups: FlowGroup[], nodes: FlowNode[], edges: FlowEdge[] }} Flow
 */

export const LIMITS = Object.freeze({ nodes: 200, edges: 400, groups: 30 });
export const KINDS = /** @type {const} */ ([
  "service",
  "store",
  "queue",
  "actor",
  "external",
]);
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
 * @param {{ id: string }[]} items
 * @param {string} path
 * @param {Problem[]} problems
 * @returns {Set<string>}
 */
function collectUniqueIds(items, path, problems) {
  /** @type {Set<string>} */
  const seen = new Set();
  items.forEach((item, index) => {
    if (item.id === "") return;
    if (seen.has(item.id)) {
      problems.push(
        problem(
          "flow/duplicate-id",
          `${path}[${index}].id`,
          `The id "${item.id}" is used twice in ${path}.`,
        ),
      );
    }
    seen.add(item.id);
  });
  return seen;
}

/**
 * @param {Flow} flow
 * @param {Problem[]} problems
 */
function checkReferences(flow, problems) {
  const groupIds = collectUniqueIds(flow.groups, "$.groups", problems);
  const nodeIds = collectUniqueIds(flow.nodes, "$.nodes", problems);
  flow.nodes.forEach((node, index) => {
    if (node.group === "" || groupIds.has(node.group)) return;
    problems.push(
      problem(
        "flow/unknown-group",
        `$.nodes[${index}].group`,
        `No group has the id "${node.group}".`,
      ),
    );
  });
  flow.edges.forEach((edge, index) => {
    for (const end of /** @type {const} */ (["from", "to"])) {
      if (edge[end] === "" || nodeIds.has(edge[end])) continue;
      problems.push(
        problem(
          "flow/unknown-node",
          `$.edges[${index}].${end}`,
          `No node has the id "${edge[end]}".`,
        ),
      );
    }
    if (edge.from !== "" && edge.from === edge.to) {
      problems.push(
        problem(
          "flow/self-edge",
          `$.edges[${index}]`,
          "An edge must connect two different nodes.",
        ),
      );
    }
  });
}

const ROOT_KEYS = [
  "type",
  "version",
  "title",
  "direction",
  "groups",
  "nodes",
  "edges",
];

/**
 * @param {Fields} input
 * @param {Problem[]} problems
 */
function checkHeader(input, problems) {
  rejectUnknownKeys(input, ROOT_KEYS, "$", problems);
  if (input.type !== "flow") {
    problems.push(
      problem("flow/bad-type", "$.type", 'The type must be "flow".'),
    );
  }
  if (input.version !== 1) {
    problems.push(
      problem(
        "flow/bad-version",
        "$.version",
        "The version must be the number 1.",
      ),
    );
  }
  if (Array.isArray(input.nodes) && input.nodes.length === 0) {
    problems.push(
      problem("flow/no-nodes", "$.nodes", "A flow needs at least one node."),
    );
  }
}

/**
 * @param {Fields} input
 * @param {Problem[]} problems
 * @returns {Flow}
 */
function readFlow(input, problems) {
  const { groups = [], edges = [] } = input;
  return {
    title: readText(input.title, "$.title", 80, problems),
    direction: readChoice(
      input.direction,
      DIRECTIONS,
      "right",
      "$.direction",
      problems,
    ),
    groups: readList(groups, "$.groups", LIMITS.groups, readGroup, problems),
    nodes: readList(input.nodes, "$.nodes", LIMITS.nodes, readNode, problems),
    edges: readList(edges, "$.edges", LIMITS.edges, readEdge, problems),
  };
}

/**
 * Converts untrusted parsed JSON into a Flow. Every later stage reads only the returned Flow.
 * @param {unknown} input
 * @returns {Result<Flow>}
 */
export function validateFlow(input) {
  if (!isRecord(input)) {
    const message = "The document root must be a JSON object.";
    return fail("VALIDATION_ERROR", [problem("flow/not-object", "$", message)]);
  }
  /** @type {Problem[]} */
  const problems = [];
  checkHeader(input, problems);
  const flow = readFlow(input, problems);
  checkReferences(flow, problems);
  return problems.length > 0 ? fail("VALIDATION_ERROR", problems) : ok(flow);
}
