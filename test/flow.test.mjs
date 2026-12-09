import assert from "node:assert/strict";
import { test } from "node:test";
import { drawFlow } from "../skill/illustrate-it/src/flow/draw.mjs";
import {
  LIMITS,
  validateFlow,
} from "../skill/illustrate-it/src/flow/validate.mjs";
import { codesOf, flowWith, loadExample, testRejections } from "./helpers.mjs";

test("validateFlow accepts the bundled example and fills the defaults", async () => {
  const result = validateFlow(await loadExample("flow"));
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

const one = (node) => flowWith({ nodes: [node], edges: [] });
const hidden = JSON.parse('{"id":"a","label":"A","__proto__":{}}');

testRejections(test, assert, "validateFlow", validateFlow, [
  ["a __proto__ key", one(hidden), "input/unknown-key"],
  [
    "a long label",
    one({ id: "a", label: "x".repeat(49) }),
    "input/text-length",
  ],
  ["a line break", one({ id: "a", label: "x\ny" }), "input/text-characters"],
  ["a bad id", one({ id: "A b", label: "A" }), "input/bad-id"],
  ["a bad kind", one({ id: "a", label: "A", kind: "x" }), "input/bad-choice"],
  ["nodes that are not a list", flowWith({ nodes: {} }), "input/not-list"],
  ["a node that is not an object", one("a"), "input/not-object"],
  [
    "an empty node list",
    flowWith({ nodes: [], edges: [] }),
    "input/empty-list",
  ],
  [
    "a duplicate node id",
    flowWith({
      nodes: [
        { id: "a", label: "A" },
        { id: "a", label: "B" },
      ],
    }),
    "input/duplicate-id",
  ],
  [
    "an unknown group",
    one({ id: "a", label: "A", group: "g" }),
    "input/unknown-id",
  ],
  [
    "an unknown edge end",
    flowWith({ edges: [{ from: "a", to: "zz" }] }),
    "input/unknown-id",
  ],
  [
    "a self edge",
    flowWith({ edges: [{ from: "a", to: "a" }] }),
    "flow/self-edge",
  ],
  [
    "an unpaired surrogate",
    flowWith({ title: "x\ud800" }),
    "input/text-characters",
  ],
]);

test("validateFlow rejects a node list above the limit without reading the items", () => {
  const nodes = Array.from({ length: LIMITS.nodes + 1 }, (_, index) => ({
    id: `n${index}`,
    label: "N",
  }));
  const result = validateFlow(flowWith({ nodes, edges: [] }));
  assert.deepEqual(codesOf(result), ["input/too-many"]);
});

test("drawFlow draws one element per node, edge, and group", async () => {
  const { body, kinds } = drawFlow(
    validateFlow(await loadExample("flow")).value,
  );
  assert.equal([...body.matchAll(/class="node /g)].length, 8);
  assert.equal([...body.matchAll(/class="edge( dashed)?"/g)].length, 8);
  assert.equal([...body.matchAll(/class="zone"/g)].length, 3);
  assert.deepEqual(kinds, ["service", "store", "queue", "actor", "external"]);
});

test("drawFlow lists only the node kinds that the flow uses", () => {
  assert.deepEqual(drawFlow(validateFlow(flowWith({})).value).kinds, [
    "service",
  ]);
});
