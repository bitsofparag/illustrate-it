import assert from "node:assert/strict";
import { test } from "node:test";
import {
  LIMITS,
  validateFlow,
} from "../skill/illustrate-it/src/flow/validate.mjs";
import { codesOf, flowWith, loadExample } from "./helpers.mjs";

test("validateFlow accepts the bundled example and fills the defaults", async () => {
  const result = validateFlow(await loadExample());
  assert.equal(result.ok, true);
  assert.equal(result.value.nodes.length, 8);
  assert.deepEqual(result.value.nodes[2], {
    id: "gateway",
    label: "API gateway",
    note: "auth, rate limit",
    kind: "service",
    group: "edge",
  });
  assert.equal(result.value.edges[5].dashed, true);
});

test("validateFlow applies defaults when optional keys are absent", () => {
  const result = validateFlow(flowWith({}));
  assert.equal(result.ok, true);
  assert.equal(result.value.direction, "right");
  assert.deepEqual(result.value.groups, []);
  assert.deepEqual(result.value.edges[0], {
    from: "a",
    to: "b",
    label: "",
    dashed: false,
  });
});

const INVALID = [
  ["a root that is not an object", [], "flow/not-object"],
  ["a wrong type", flowWith({ type: "graph" }), "flow/bad-type"],
  ["a wrong version", flowWith({ version: "1" }), "flow/bad-version"],
  ["an unknown root key", flowWith({ script: "x" }), "flow/unknown-key"],
  [
    "a __proto__ key",
    JSON.parse(
      '{"type":"flow","version":1,"title":"t","nodes":[{"id":"a","label":"A","__proto__":{}}]}',
    ),
    "flow/unknown-key",
  ],
  ["a title that is not text", flowWith({ title: 7 }), "flow/not-text"],
  ["an empty title", flowWith({ title: "   " }), "flow/text-length"],
  [
    "a label that is too long",
    flowWith({ nodes: [{ id: "a", label: "x".repeat(49) }], edges: [] }),
    "flow/text-length",
  ],
  [
    "a line break in a label",
    flowWith({ nodes: [{ id: "a", label: "x\ny" }], edges: [] }),
    "flow/text-characters",
  ],
  [
    "an unpaired surrogate",
    flowWith({ title: "x" + String.fromCharCode(0xd800) }),
    "flow/text-characters",
  ],
  [
    "a bad id",
    flowWith({ nodes: [{ id: "A b", label: "A" }], edges: [] }),
    "flow/bad-id",
  ],
  [
    "a bad kind",
    flowWith({ nodes: [{ id: "a", label: "A", kind: "cloud" }], edges: [] }),
    "flow/bad-choice",
  ],
  ["nodes that are not a list", flowWith({ nodes: {} }), "flow/not-list"],
  [
    "a node that is not an object",
    flowWith({ nodes: ["a"], edges: [] }),
    "flow/not-object",
  ],
  ["an empty node list", flowWith({ nodes: [], edges: [] }), "flow/no-nodes"],
  [
    "a duplicate node id",
    flowWith({
      nodes: [
        { id: "a", label: "A" },
        { id: "a", label: "B" },
      ],
      edges: [],
    }),
    "flow/duplicate-id",
  ],
  [
    "an unknown group",
    flowWith({ nodes: [{ id: "a", label: "A", group: "g" }], edges: [] }),
    "flow/unknown-group",
  ],
  [
    "an unknown edge end",
    flowWith({ edges: [{ from: "a", to: "zz" }] }),
    "flow/unknown-node",
  ],
  [
    "a self edge",
    flowWith({ edges: [{ from: "a", to: "a" }] }),
    "flow/self-edge",
  ],
];

for (const [name, input, code] of INVALID) {
  test(`validateFlow rejects ${name}`, () => {
    const result = validateFlow(input);
    assert.equal(result.ok, false);
    assert.equal(result.code, "VALIDATION_ERROR");
    assert.ok(
      codesOf(result).includes(code),
      `expected ${code}, got ${codesOf(result).join(", ")}`,
    );
  });
}

test("validateFlow rejects a node list above the limit without reading the items", () => {
  const nodes = Array.from({ length: LIMITS.nodes + 1 }, (_, index) => ({
    id: `n${index}`,
    label: "N",
  }));
  const result = validateFlow(flowWith({ nodes, edges: [] }));
  assert.deepEqual(codesOf(result), ["flow/too-many"]);
});

test("validateFlow reports every problem in one pass", () => {
  const result = validateFlow({
    type: "x",
    version: 2,
    title: "",
    nodes: [{ id: "1", label: "" }],
  });
  assert.ok(codesOf(result).length >= 5);
});
