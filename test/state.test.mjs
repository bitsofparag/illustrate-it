import assert from "node:assert/strict";
import { test } from "node:test";
import { drawState } from "../skill/illustrate-it/src/state/draw.mjs";
import { validateState } from "../skill/illustrate-it/src/state/validate.mjs";
import { loadExample, minimal, testRejections } from "./helpers.mjs";

function stateWith(changes) {
  const states = [
    { id: "a", label: "A" },
    { id: "b", label: "B", kind: "final" },
  ];
  const transitions = [{ from: "a", to: "b", label: "go" }];
  return { ...minimal("state"), states, transitions, ...changes };
}

function draw(input) {
  const result = validateState(input);
  assert.equal(result.ok, true, JSON.stringify(result.problems));
  return drawState(result.value);
}

const warningCodes = (drawing) => drawing.warnings.map((entry) => entry.code);

test("validateState accepts the example and fills the defaults", async () => {
  const { value } = validateState(await loadExample("state"));
  assert.equal(value.start, "pending");
  assert.deepEqual(value.states[1], {
    id: "paid",
    label: "Paid",
    note: "",
    final: false,
  });
  assert.equal(value.states[4].final, true);
  assert.deepEqual(value.transitions[1], {
    from: "pending",
    to: "pending",
    label: "retry payment",
  });
});

test("validateState accepts a state machine without transitions", () => {
  assert.deepEqual(validateState(minimal("state")).value.transitions, []);
});

testRejections(test, assert, "validateState", validateState, [
  ["a missing start", { ...stateWith({}), start: undefined }, "input/bad-id"],
  [
    "a start that names no state",
    stateWith({ start: "z" }),
    "input/unknown-id",
  ],
  [
    "an empty state list",
    stateWith({ states: [], transitions: [] }),
    "input/empty-list",
  ],
  [
    "a duplicate state id",
    stateWith({
      states: [
        { id: "a", label: "A" },
        { id: "a", label: "B" },
      ],
    }),
    "input/duplicate-id",
  ],
  [
    "a transition to an unknown state",
    stateWith({ transitions: [{ from: "a", to: "z" }] }),
    "input/unknown-id",
  ],
  [
    "a bad kind",
    stateWith({ states: [{ id: "a", label: "A", kind: "start" }] }),
    "input/bad-choice",
  ],
  [
    "an unknown state key",
    stateWith({ states: [{ id: "a", label: "A", final: true }] }),
    "input/unknown-key",
  ],
  ["a bad direction", stateWith({ direction: "left" }), "input/bad-choice"],
  [
    "a long transition label",
    stateWith({ transitions: [{ from: "a", to: "b", label: "x".repeat(33) }] }),
    "input/text-length",
  ],
]);

test("drawState draws one start dot and one ring per final state", async () => {
  const drawing = draw(await loadExample("state"));
  assert.equal([...drawing.body.matchAll(/class="start-dot"/g)].length, 1);
  assert.equal([...drawing.body.matchAll(/class="ring"/g)].length, 2);
  assert.equal([...drawing.body.matchAll(/class="state"/g)].length, 6);
  assert.equal([...drawing.body.matchAll(/class="edge"/g)].length, 9);
  assert.deepEqual(drawing.kinds, []);
});

test("drawState widens a state until the label of its self transition fits", () => {
  const loop = { from: "a", to: "a", label: "retry with a long label text" };
  const plain = draw(stateWith({}));
  const looped = draw(
    stateWith({ transitions: [{ from: "a", to: "b" }, loop] }),
  );
  assert.ok(looped.width > plain.width);
  assert.match(looped.body, /class="edge-label anchor-start"/);
  assert.deepEqual(looped.warnings, []);
});

test("drawState warns about a state that no path from the start reaches", () => {
  const states = [
    ...stateWith({}).states,
    { id: "c", label: "C", kind: "final" },
  ];
  const drawing = draw(stateWith({ states }));
  assert.deepEqual(warningCodes(drawing), ["state/unreachable"]);
  assert.equal(drawing.warnings[0].path, "$.states[2]");
});

test("drawState warns about a state that is not final and that no transition leaves", () => {
  const states = [
    { id: "a", label: "A" },
    { id: "b", label: "B" },
  ];
  const loop = { from: "b", to: "b", label: "poll" };
  const drawing = draw(
    stateWith({ states, transitions: [{ from: "a", to: "b" }, loop] }),
  );
  assert.deepEqual(warningCodes(drawing), ["state/dead-end"]);
  assert.equal(drawing.warnings[0].path, "$.states[1]");
});

test("drawState terminates on a cycle of transitions", () => {
  const back = { from: "b", to: "a", label: "reopen" };
  const drawing = draw(
    stateWith({ transitions: [{ from: "a", to: "b", label: "close" }, back] }),
  );
  assert.deepEqual(drawing.summary, { states: 2, transitions: 2 });
});

test("validateState reads the direction and defaults to right", () => {
  assert.equal(validateState(stateWith({})).value.direction, "right");
  const down = validateState(stateWith({ direction: "down" }));
  assert.equal(down.value.direction, "down");
});

test("drawState advances the states along y when the direction is down", () => {
  const loop = { from: "b", to: "b", label: "poll" };
  const transitions = [{ from: "a", to: "b", label: "go" }, loop];
  const right = draw(stateWith({ transitions }));
  const down = draw(stateWith({ transitions, direction: "down" }));
  assert.ok(down.height > right.height);
  assert.ok(down.width < right.width);
  assert.equal([...down.body.matchAll(/class="edge"/g)].length, 3);
  assert.match(down.body, /class="edge-label anchor-start"[^>]*>poll</);
});
