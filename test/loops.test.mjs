import assert from "node:assert/strict";
import { test } from "node:test";
import { need } from "../skill/illustrate-it/src/layout/graph.mjs";
import { labelBox } from "../skill/illustrate-it/src/layout/labels.mjs";
import { layoutGraph } from "../skill/illustrate-it/src/layout/layout.mjs";

const WIDTH = 120;

/** Builds a graph of cards. Each edge is [from, to] or [from, to, label]. */
function graphOf(ids, edges, direction = "right") {
  return {
    direction,
    groups: [],
    nodes: ids.map((id) => ({ id, group: "", w: WIDTH, h: 42 })),
    edges: edges.map(([from, to, label = ""]) => ({ from, to, label })),
  };
}

const LONG = "retry with a long label text";

test("layoutGraph draws an edge from a node to itself as a loop above the node", () => {
  const graph = graphOf(
    ["a", "b"],
    [
      ["a", "a", "retry"],
      ["a", "b"],
    ],
  );
  const layout = layoutGraph(graph);
  const [loop, straight] = layout.routes;
  const box = need(layout.boxes, "a");
  assert.equal(loop.loop, true);
  assert.equal(loop.points.length, 4);
  assert.equal(loop.anchor, "start");
  assert.ok(loop.points.every((point) => point.y <= box.y && point.y >= 0));
  assert.ok(
    loop.points.every((point) => point.x > box.x && point.x < box.x + box.w),
  );
  assert.equal(straight.loop, false);
  assert.ok(need(layout.boxes, "b").x > box.x);
});

test("layoutGraph terminates when the only edge is a loop", () => {
  const layout = layoutGraph(graphOf(["a"], [["a", "a", "poll"]]));
  assert.equal(layout.routes[0].loop, true);
});

test("layoutGraph widens a node until the label of its loop ends above the node", () => {
  const graph = graphOf(
    ["a", "b"],
    [
      ["a", "a", LONG],
      ["a", "b", "a long label on another edge"],
    ],
  );
  const layout = layoutGraph(graph);
  const [a, b] = [need(layout.boxes, "a"), need(layout.boxes, "b")];
  const label = labelBox(LONG, layout.routes[0]);
  assert.equal(b.w, WIDTH);
  assert.ok(a.w > WIDTH);
  assert.ok(label.x >= a.x && label.x + label.w <= a.x + a.w);
});

test("layoutGraph draws a loop beside the node when ranks run down", () => {
  const edges = [
    ["a", "b"],
    ["a", "c"],
    ["b", "b", LONG],
  ];
  const layout = layoutGraph(graphOf(["a", "b", "c"], edges, "down"));
  const loop = layout.routes[2];
  const [b, c] = [need(layout.boxes, "b"), need(layout.boxes, "c")];
  const label = labelBox(LONG, loop);
  assert.equal(b.w, WIDTH);
  assert.equal(loop.anchor, "start");
  assert.ok(loop.points.every((point) => point.x >= b.x + b.w));
  assert.ok(loop.points.every((point) => point.y > b.y && point.y < b.y + b.h));
  assert.ok(label.x > Math.max(...loop.points.map((point) => point.x)) - 8);
  assert.ok(label.x + label.w <= layout.width);
  const clear = c.x >= label.x + label.w || c.x + c.w <= b.x;
  assert.ok(clear, "the neighbor in the rank covers the loop label");
});

test("layoutGraph keeps a node with a loop centered under its neighbor when ranks run down", () => {
  const layout = layoutGraph(
    graphOf(
      ["a", "b"],
      [
        ["a", "b"],
        ["b", "b", "poll"],
      ],
      "down",
    ),
  );
  const [a, b] = [need(layout.boxes, "a"), need(layout.boxes, "b")];
  assert.equal(a.x + a.w / 2, b.x + b.w / 2);
  const [from, to] = [layout.routes[0].points[0], layout.routes[0].points[1]];
  assert.equal(from.x, to.x);
});
