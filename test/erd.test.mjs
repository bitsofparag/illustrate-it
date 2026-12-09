import assert from "node:assert/strict";
import { test } from "node:test";
import { drawErd } from "../skill/illustrate-it/src/erd/draw.mjs";
import {
  LIMITS,
  validateErd,
} from "../skill/illustrate-it/src/erd/validate.mjs";
import { codesOf, loadExample, minimal, testRejections } from "./helpers.mjs";

function erdWith(changes) {
  const entities = [
    { id: "a", fields: [{ name: "id", type: "uuid", key: "pk" }] },
    { id: "b", label: "Table B", fields: [{ name: "a_id", key: "fk" }] },
  ];
  const relations = [{ from: "a", to: "b" }];
  return { ...minimal("erd"), entities, relations, ...changes };
}

function draw(input) {
  const result = validateErd(input);
  assert.equal(result.ok, true, JSON.stringify(result.problems));
  return drawErd(result.value);
}

const withField = (field) =>
  erdWith({ entities: [{ id: "a", fields: [field] }], relations: [] });

test("validateErd accepts the example and fills the defaults", async () => {
  const { value } = validateErd(await loadExample("erd"));
  assert.equal(value.entities[0].label, "customers");
  assert.deepEqual(value.entities[0].fields[2], {
    name: "created_at",
    type: "timestamptz",
    key: "none",
  });
  assert.deepEqual(value.relations[0], {
    from: "customers",
    to: "orders",
    label: "places",
    kind: "one-to-many",
  });
});

test("validateErd keeps an explicit label and accepts an entity without fields", () => {
  const { value } = validateErd(erdWith({}));
  assert.equal(value.entities[1].label, "Table B");
  assert.deepEqual(validateErd(minimal("erd")).value.entities[0].fields, []);
});

testRejections(test, assert, "validateErd", validateErd, [
  [
    "an empty entity list",
    erdWith({ entities: [], relations: [] }),
    "input/empty-list",
  ],
  [
    "a duplicate entity id",
    erdWith({ entities: [{ id: "a" }, { id: "a" }] }),
    "input/duplicate-id",
  ],
  [
    "a relation to an unknown entity",
    erdWith({ relations: [{ from: "a", to: "z" }] }),
    "input/unknown-id",
  ],
  [
    "a bad relation kind",
    erdWith({ relations: [{ from: "a", to: "b", kind: "1:n" }] }),
    "input/bad-choice",
  ],
  [
    "a bad field key",
    withField({ name: "id", key: "primary" }),
    "input/bad-choice",
  ],
  ["a field without a name", withField({ type: "uuid" }), "input/not-text"],
  [
    "an unknown field key name",
    withField({ name: "id", nullable: true }),
    "input/unknown-key",
  ],
  [
    "fields that are not a list",
    erdWith({ entities: [{ id: "a", fields: "id" }] }),
    "input/not-list",
  ],
  [
    "two fields with one name",
    erdWith({
      entities: [{ id: "a", fields: [{ name: "id" }, { name: "id" }] }],
      relations: [],
    }),
    "erd/duplicate-field",
  ],
]);

test("validateErd rejects a field list above the limit", () => {
  const fields = Array.from({ length: LIMITS.fields + 1 }, (_, index) => ({
    name: `f${index}`,
  }));
  const result = validateErd(
    erdWith({ entities: [{ id: "a", fields }], relations: [] }),
  );
  assert.deepEqual(codesOf(result), ["input/too-many"]);
});

test("drawErd draws one table per entity and one row per field", async () => {
  const drawing = draw(await loadExample("erd"));
  assert.equal([...drawing.body.matchAll(/class="entity"/g)].length, 5);
  assert.equal([...drawing.body.matchAll(/class="field"/g)].length, 16);
  assert.equal([...drawing.body.matchAll(/class="type"/g)].length, 16);
  assert.equal([...drawing.body.matchAll(/class="key"/g)].length, 10);
  assert.equal([...drawing.body.matchAll(/>PK FK</g)].length, 2);
  assert.deepEqual(drawing.summary, { entities: 5, fields: 16, relations: 5 });
});

test("drawErd draws the marker of each relation end", () => {
  const kinds = {
    "one-to-one": ["one", "one"],
    "one-to-many": ["one", "many"],
    "many-to-one": ["many", "one"],
    "many-to-many": ["many", "many"],
  };
  for (const [kind, [start, end]] of Object.entries(kinds)) {
    const { body } = draw(
      erdWith({ relations: [{ from: "a", to: "b", kind }] }),
    );
    assert.ok(
      body.includes(`marker-start="url(#${start})" marker-end="url(#${end})"`),
      kind,
    );
  }
});

test("drawErd draws a relation from an entity to itself as a loop", () => {
  const loop = { from: "a", to: "a", label: "parent of a very long relation" };
  const plain = draw(erdWith({ relations: [] }));
  const looped = draw(erdWith({ relations: [loop] }));
  assert.equal([...looped.body.matchAll(/class="edge"/g)].length, 1);
  assert.ok(looped.width > plain.width);
});

test("drawErd makes a table wide enough for its longest row", () => {
  const short = draw(withField({ name: "id", type: "uuid" }));
  const long = draw(
    withField({ name: "a_field_with_a_very_long_name", type: "timestamptz" }),
  );
  assert.ok(long.width > short.width);
  assert.doesNotMatch(draw(minimal("erd")).body, /class="rule"/);
});

test("validateErd reads the direction and defaults to right", () => {
  assert.equal(validateErd(erdWith({})).value.direction, "right");
  const down = validateErd(erdWith({ direction: "down" }));
  assert.equal(down.value.direction, "down");
  assert.deepEqual(codesOf(validateErd(erdWith({ direction: "up" }))), [
    "input/bad-choice",
  ]);
});

test("drawErd advances the tables along y when the direction is down", () => {
  const relations = [{ from: "a", to: "b", label: "owns" }];
  const right = draw(erdWith({ relations }));
  const down = draw(erdWith({ relations, direction: "down" }));
  assert.ok(down.height > right.height);
  assert.ok(down.width < right.width);
  assert.match(down.body, />owns</);
});
