import assert from "node:assert/strict";
import { test } from "node:test";
import { validateFlow } from "../skill/illustrate-it/src/flow/validate.mjs";
import { layoutFlow } from "../skill/illustrate-it/src/layout/layout.mjs";
import { textWidth } from "../skill/illustrate-it/src/render/text.mjs";
import { flowWith, loadExample } from "./helpers.mjs";

function layoutOf(input) {
  const result = validateFlow(input);
  assert.equal(result.ok, true, JSON.stringify(result.problems));
  return layoutFlow(result.value);
}

function boxOf(layout, id) {
  return layout.nodes.find((placed) => placed.node.id === id).box;
}

function overlaps(a, b) {
  return (
    a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
  );
}

function assertNoNodeOverlap(layout) {
  layout.nodes.forEach((first, index) => {
    for (const second of layout.nodes.slice(index + 1)) {
      assert.equal(
        overlaps(first.box, second.box),
        false,
        `${first.node.id} overlaps ${second.node.id}`,
      );
    }
  });
}

test("layoutFlow places the head of each edge after its tail along x", async () => {
  const layout = layoutOf(await loadExample());
  for (const { edge } of layout.edges) {
    assert.ok(
      boxOf(layout, edge.to).x > boxOf(layout, edge.from).x,
      `${edge.from} -> ${edge.to}`,
    );
  }
  assertNoNodeOverlap(layout);
});

test("layoutFlow keeps every box inside the canvas", async () => {
  const layout = layoutOf(await loadExample());
  for (const { box } of [...layout.nodes, ...layout.groups]) {
    assert.ok(
      box.x >= 0 &&
        box.y >= 0 &&
        box.x + box.w <= layout.width &&
        box.y + box.h <= layout.height,
    );
  }
});

test("layoutFlow keeps group rectangles clear of non-member nodes", async () => {
  const layout = layoutOf(await loadExample());
  assert.deepEqual(layout.warnings, []);
  for (const { group, box } of layout.groups) {
    for (const placed of layout.nodes.filter(
      (entry) => entry.node.group !== group.id,
    )) {
      assert.equal(
        overlaps(box, placed.box),
        false,
        `${group.id} covers ${placed.node.id}`,
      );
    }
  }
});

test("layoutFlow advances ranks along y when the direction is down", () => {
  const layout = layoutOf(
    flowWith({
      direction: "down",
      edges: [{ from: "a", to: "b", label: "calls" }],
    }),
  );
  assert.equal(layout.horizontal, false);
  assert.ok(boxOf(layout, "b").y > boxOf(layout, "a").y);
});

test("layoutFlow terminates on a cycle and draws the closing edge backward", () => {
  const nodes = ["a", "b", "c"].map((id) => ({ id, label: id.toUpperCase() }));
  const edges = [
    { from: "a", to: "b" },
    { from: "b", to: "c" },
    { from: "c", to: "a" },
  ];
  const layout = layoutOf(flowWith({ nodes, edges }));
  const closing = layout.edges[2].points;
  assert.ok(closing[0].x > closing.at(-1).x);
  assertNoNodeOverlap(layout);
});

test("layoutFlow routes an edge that skips a rank through one carrier point", () => {
  const nodes = ["a", "b", "c"].map((id) => ({ id, label: id.toUpperCase() }));
  const edges = [
    { from: "a", to: "b" },
    { from: "b", to: "c" },
    { from: "a", to: "c" },
  ];
  const layout = layoutOf(flowWith({ nodes, edges }));
  assert.equal(layout.edges[2].points.length, 3);
  assert.equal(layout.edges[0].points.length, 2);
});

test("layoutFlow handles one node, no edges, and a group without members", () => {
  const layout = layoutOf(
    flowWith({
      nodes: [{ id: "a", label: "A" }],
      edges: [],
      groups: [{ id: "g", label: "Empty" }],
    }),
  );
  assert.equal(layout.nodes.length, 1);
  assert.deepEqual(layout.groups, []);
});

test("layoutFlow returns the same layout for the same flow", async () => {
  const example = await loadExample();
  assert.deepEqual(layoutOf(example), layoutOf(example));
});

test("textWidth counts a CJK character as wider than a Latin letter", () => {
  assert.ok(textWidth(String.fromCodePoint(0x4e2d), 10) > textWidth("a", 10));
});
