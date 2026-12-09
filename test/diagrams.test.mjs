import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createBuilder,
  pipeline,
} from "../skill/illustrate-it/src/builder.mjs";
import { buildDrawing } from "../skill/illustrate-it/src/diagrams.mjs";
import { drawSequence } from "../skill/illustrate-it/src/sequence/draw.mjs";
import { validateSequence } from "../skill/illustrate-it/src/sequence/validate.mjs";
import { TYPES, codesOf, loadExample, minimal } from "./helpers.mjs";

const SUMMARIES = {
  flow: { nodes: 8, edges: 8, groups: 3 },
  sequence: { participants: 6, messages: 9 },
  state: { states: 6, transitions: 8 },
  erd: { entities: 5, fields: 16, relations: 5 },
};

for (const type of TYPES) {
  test(`buildDrawing draws the ${type} example without a warning`, async () => {
    const example = await loadExample(type);
    const result = buildDrawing(example);
    assert.equal(result.ok, true, JSON.stringify(result.problems));
    assert.equal(result.value.title, example.title);
    assert.deepEqual(result.value.summary, SUMMARIES[type]);
    assert.deepEqual(result.value.warnings, []);
    assert.ok(result.value.width > 0 && result.value.height > 0);
    assert.doesNotMatch(result.value.body, /NaN|undefined|Infinity/);
  });

  test(`buildDrawing draws the smallest ${type} document`, () => {
    const result = buildDrawing(minimal(type));
    assert.equal(result.ok, true, JSON.stringify(result.problems));
  });

  test(`buildDrawing returns the same ${type} drawing for the same input`, async () => {
    const example = await loadExample(type);
    assert.deepEqual(buildDrawing(example), buildDrawing(example));
  });

  const shared = [
    ["an unknown root key", { script: "x" }, "input/unknown-key"],
    ["a wrong version", { version: "1" }, "input/bad-version"],
    ["a title that is not text", { title: 7 }, "input/not-text"],
    ["an empty title", { title: "   " }, "input/text-length"],
    ["a line break in the title", { title: "a\nb" }, "input/text-characters"],
  ];
  for (const [name, change, code] of shared) {
    test(`buildDrawing rejects ${name} in a ${type} document`, () => {
      const result = buildDrawing({ ...minimal(type), ...change });
      assert.ok(codesOf(result).includes(code), codesOf(result).join(", "));
    });
  }
}

test("buildDrawing rejects a root that is not an object", () => {
  for (const input of [[], null, "flow", 7]) {
    assert.deepEqual(codesOf(buildDrawing(input)), ["input/not-object"]);
  }
});

test("buildDrawing rejects a type that names no diagram type", () => {
  const types = [undefined, 7, "graph", "constructor", "__proto__", "has"];
  for (const type of types) {
    const result = buildDrawing({ ...minimal("flow"), type });
    assert.deepEqual(codesOf(result), ["input/bad-type"], String(type));
    assert.match(result.problems[0].message, /flow, sequence, state, erd/);
  }
});

test("buildDrawing reports every problem of a document in one pass", () => {
  const input = { type: "flow", version: 2, title: "", nodes: [{ id: "1" }] };
  assert.ok(codesOf(buildDrawing(input)).length >= 4);
});

test("createBuilder returns a function that accepts the listed types only", () => {
  const types = new Map([
    ["sequence", pipeline(validateSequence, drawSequence)],
  ]);
  const build = createBuilder(types);
  assert.deepEqual(
    build(minimal("sequence")),
    buildDrawing(minimal("sequence")),
  );
  const result = build(minimal("flow"));
  assert.deepEqual(codesOf(result), ["input/bad-type"]);
  assert.match(result.problems[0].message, /one of: sequence\.$/);
  assert.deepEqual(codesOf(build(null)), ["input/not-object"]);
});
