import assert from "node:assert/strict";
import { test } from "node:test";
import { drawSequence } from "../skill/illustrate-it/src/sequence/draw.mjs";
import {
  LIMITS,
  validateSequence,
} from "../skill/illustrate-it/src/sequence/validate.mjs";
import { textWidth } from "../skill/illustrate-it/src/render/text.mjs";
import {
  codesOf,
  loadExample,
  minimal,
  numbersAfter,
  testRejections,
} from "./helpers.mjs";

function sequenceWith(changes) {
  const participants = ["a", "b", "c"].map((id) => ({ id, label: id }));
  const messages = [{ from: "a", to: "b", label: "call" }];
  return { ...minimal("sequence"), participants, messages, ...changes };
}

function draw(input) {
  const result = validateSequence(input);
  assert.equal(result.ok, true, JSON.stringify(result.problems));
  return drawSequence(result.value);
}

const lifelines = (drawing) =>
  numbersAfter(drawing.body, 'class="lifeline" d="M');

test("validateSequence accepts the example and fills the defaults", async () => {
  const { value } = validateSequence(await loadExample("sequence"));
  assert.deepEqual(value.participants[1], {
    id: "web",
    label: "Web app",
    kind: "service",
  });
  assert.deepEqual(value.messages[0], {
    from: "shopper",
    to: "web",
    label: "click Pay",
    dashed: false,
  });
  assert.equal(value.messages[4].dashed, true);
});

testRejections(test, assert, "validateSequence", validateSequence, [
  [
    "an empty participant list",
    sequenceWith({ participants: [] }),
    "input/empty-list",
  ],
  ["an empty message list", sequenceWith({ messages: [] }), "input/empty-list"],
  [
    "a missing message list",
    { ...sequenceWith({}), messages: undefined },
    "input/not-list",
  ],
  [
    "a duplicate participant id",
    sequenceWith({
      participants: [
        { id: "a", label: "A" },
        { id: "a", label: "B" },
      ],
    }),
    "input/duplicate-id",
  ],
  [
    "an unknown sender",
    sequenceWith({ messages: [{ from: "z", to: "a", label: "m" }] }),
    "input/unknown-id",
  ],
  [
    "a message without a label",
    sequenceWith({ messages: [{ from: "a", to: "b" }] }),
    "input/not-text",
  ],
  [
    "a bad line",
    sequenceWith({
      messages: [{ from: "a", to: "b", label: "m", line: "wavy" }],
    }),
    "input/bad-choice",
  ],
  [
    "an unknown message key",
    sequenceWith({ messages: [{ from: "a", to: "b", label: "m", note: "n" }] }),
    "input/unknown-key",
  ],
  [
    "a bad participant kind",
    sequenceWith({ participants: [{ id: "a", label: "A", kind: "x" }] }),
    "input/bad-choice",
  ],
]);

test("validateSequence rejects a participant list above the limit", () => {
  const participants = Array.from(
    { length: LIMITS.participants + 1 },
    (_, index) => ({
      id: `p${index}`,
      label: "P",
    }),
  );
  assert.ok(
    codesOf(validateSequence(sequenceWith({ participants }))).includes(
      "input/too-many",
    ),
  );
});

test("drawSequence places the lifelines from left to right in participant order", async () => {
  const drawing = draw(await loadExample("sequence"));
  const xs = lifelines(drawing);
  assert.equal(xs.length, 6);
  assert.deepEqual(
    xs,
    [...xs].sort((a, b) => a - b),
  );
  assert.equal(new Set(xs).size, 6);
  assert.ok(xs.at(-1) < drawing.width);
});

test("drawSequence moves two lifelines apart until the label between them fits", () => {
  const label = "a label that is wider than two participant cards";
  const narrow = lifelines(draw(sequenceWith({})));
  const wide = lifelines(
    draw(sequenceWith({ messages: [{ from: "b", to: "a", label }] })),
  );
  assert.ok(wide[1] - wide[0] >= textWidth(label, 11.5));
  assert.ok(wide[1] - wide[0] > narrow[1] - narrow[0]);
  assert.equal(wide[2] - wide[1], narrow[2] - narrow[1]);
});

test("drawSequence widens the canvas for a self message on the last lifeline", () => {
  const label = "a long step inside the last participant";
  const plain = draw(sequenceWith({}));
  const inner = draw(
    sequenceWith({ messages: [{ from: "c", to: "c", label }] }),
  );
  assert.ok(inner.width >= lifelines(inner)[2] + textWidth(label, 11.5));
  assert.ok(inner.width > plain.width);
  assert.match(inner.body, /class="edge-label anchor-start"/);
});

test("drawSequence adds one row per message and draws a reply dashed", () => {
  const call = { from: "a", to: "b", label: "call" };
  const reply = { from: "b", to: "a", label: "reply", line: "dashed" };
  const one = draw(sequenceWith({ messages: [call] }));
  const two = draw(sequenceWith({ messages: [call, reply] }));
  assert.ok(two.height > one.height);
  assert.equal([...two.body.matchAll(/class="edge"/g)].length, 1);
  assert.equal([...two.body.matchAll(/class="edge dashed"/g)].length, 1);
  assert.deepEqual(two.summary, { participants: 3, messages: 2 });
  assert.deepEqual(two.kinds, ["service"]);
});
