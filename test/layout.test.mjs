import assert from "node:assert/strict";
import { test } from "node:test";
import { validateFlow } from "../skill/illustrate-it/src/flow/validate.mjs";
import { need } from "../skill/illustrate-it/src/layout/graph.mjs";
import { layoutGraph } from "../skill/illustrate-it/src/layout/layout.mjs";
import {
  loopWidth,
  pairRoutes,
} from "../skill/illustrate-it/src/layout/route.mjs";
import { measureCard } from "../skill/illustrate-it/src/render/shapes.mjs";
import { textWidth } from "../skill/illustrate-it/src/render/text.mjs";
import { loadExample } from "./helpers.mjs";

/** Builds a graph of cards. Each edge is [from, to] or [from, to, label]. */
function graphOf(ids, edges, changes = {}) {
  return {
    direction: "right",
    groups: [],
    nodes: ids.map((id) => ({ id, group: "", w: 120, h: 42 })),
    edges: edges.map(([from, to, label = ""]) => ({ from, to, label })),
    ...changes,
  };
}

async function exampleGraph() {
  const flow = validateFlow(await loadExample("flow")).value;
  const nodes = flow.nodes.map((node) => ({
    id: node.id,
    group: node.group,
    ...measureCard(node.label, node.note),
  }));
  return { ...flow, nodes };
}

function overlaps(a, b) {
  return (
    a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
  );
}

function assertNoNodeOverlap(graph, layout) {
  graph.nodes.forEach((first, index) => {
    for (const second of graph.nodes.slice(index + 1)) {
      const pair = [
        need(layout.boxes, first.id),
        need(layout.boxes, second.id),
      ];
      assert.equal(
        overlaps(...pair),
        false,
        `${first.id} overlaps ${second.id}`,
      );
    }
  });
}

test("layoutGraph places the head of each edge after its tail along x", async () => {
  const graph = await exampleGraph();
  const layout = layoutGraph(graph);
  for (const edge of graph.edges) {
    const [from, to] = [
      need(layout.boxes, edge.from),
      need(layout.boxes, edge.to),
    ];
    assert.ok(to.x > from.x, `${edge.from} -> ${edge.to}`);
  }
  assertNoNodeOverlap(graph, layout);
});

test("layoutGraph keeps every box and every route point inside the canvas", async () => {
  const graph = await exampleGraph();
  const layout = layoutGraph(graph);
  const boxes = [
    ...layout.boxes.values(),
    ...layout.groups.map((placed) => placed.box),
  ];
  for (const box of boxes) {
    assert.ok(box.x >= 0 && box.y >= 0);
    assert.ok(box.x + box.w <= layout.width && box.y + box.h <= layout.height);
  }
  for (const point of layout.routes.flatMap((route) => route.points)) {
    assert.ok(point.x >= 0 && point.x <= layout.width);
    assert.ok(point.y >= 0 && point.y <= layout.height);
  }
});

test("layoutGraph keeps group rectangles clear of non-member nodes", async () => {
  const graph = await exampleGraph();
  const layout = layoutGraph(graph);
  assert.deepEqual(layout.warnings, []);
  assert.equal(layout.groups.length, 3);
  for (const { group, box } of layout.groups) {
    for (const node of graph.nodes.filter(
      (entry) => entry.group !== group.id,
    )) {
      const covered = overlaps(box, need(layout.boxes, node.id));
      assert.equal(covered, false, `${group.id} covers ${node.id}`);
    }
  }
});

test("layoutGraph advances ranks along y when the direction is down", () => {
  const layout = layoutGraph(
    graphOf(["a", "b"], [["a", "b", "calls"]], { direction: "down" }),
  );
  assert.equal(layout.horizontal, false);
  assert.ok(need(layout.boxes, "b").y > need(layout.boxes, "a").y);
});

test("layoutGraph terminates on a cycle and draws the closing edge backward", () => {
  const graph = graphOf(
    ["a", "b", "c"],
    [
      ["a", "b"],
      ["b", "c"],
      ["c", "a"],
    ],
  );
  const layout = layoutGraph(graph);
  const closing = layout.routes[2].points;
  assert.ok(closing[0].x > closing.at(-1).x);
  assertNoNodeOverlap(graph, layout);
});

test("layoutGraph routes an edge that skips a rank through one carrier point", () => {
  const layout = layoutGraph(
    graphOf(
      ["a", "b", "c"],
      [
        ["a", "b"],
        ["b", "c"],
        ["a", "c"],
      ],
    ),
  );
  assert.equal(layout.routes[2].points.length, 3);
  assert.equal(layout.routes[0].points.length, 2);
});

test("layoutGraph handles one node, no edges, and a group without members", () => {
  const groups = [{ id: "g", label: "Empty" }];
  const layout = layoutGraph(graphOf(["a"], [], { groups }));
  assert.equal(layout.boxes.size, 1);
  assert.deepEqual(layout.groups, []);
  assert.deepEqual(layout.routes, []);
});

test("layoutGraph returns the same layout for the same graph", async () => {
  assert.deepEqual(
    layoutGraph(await exampleGraph()),
    layoutGraph(await exampleGraph()),
  );
});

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

test("layoutGraph gives each edge on one side of a node its own attach point", () => {
  const edges = [
    ["a", "c"],
    ["b", "c"],
    ["c", "d"],
    ["c", "e"],
  ];
  const layout = layoutGraph(graphOf(["a", "b", "c", "d", "e"], edges));
  const box = need(layout.boxes, "c");
  const [fromA, fromB, toD, toE] = layout.routes.map((route) => route.points);
  assert.notEqual(fromA.at(-1).y, fromB.at(-1).y);
  assert.notEqual(toD[0].y, toE[0].y);
  for (const point of [fromA.at(-1), fromB.at(-1), toD[0], toE[0]]) {
    assert.ok(point.y > box.y && point.y < box.y + box.h);
  }
  const upperFirst = need(layout.boxes, "a").y < need(layout.boxes, "b").y;
  assert.equal(fromA.at(-1).y < fromB.at(-1).y, upperFirst);
});

test("layoutGraph separates two edges that connect the same two nodes", () => {
  const layout = layoutGraph(
    graphOf(
      ["a", "b"],
      [
        ["a", "b", "pause"],
        ["b", "a", "resume"],
      ],
    ),
  );
  const [forward, backward] = layout.routes;
  assert.ok(Math.abs(forward.points[0].y - backward.points.at(-1).y) >= 10);
  assert.ok(forward.points[0].x < forward.points.at(-1).x);
  assert.ok(backward.points[0].x > backward.points.at(-1).x);
  assert.ok(backward.label.y - forward.label.y >= 20);
});

test("layoutGraph puts the labels of two parallel edges on opposite sides when ranks run down", () => {
  const graph = graphOf(
    ["a", "b"],
    [
      ["a", "b", "pause"],
      ["b", "a", "resume"],
    ],
    { direction: "down" },
  );
  const [forward, backward] = layoutGraph(graph).routes;
  assert.deepEqual([forward.anchor, backward.anchor], ["end", "start"]);
  assert.ok(forward.label.x < backward.label.x);
});

test("loopWidth is 0 without a loop and grows with the loop label", () => {
  const edges = [
    { from: "a", to: "b", label: "a long label on another edge" },
    { from: "a", to: "a", label: "retry" },
  ];
  assert.equal(loopWidth("b", edges), 0);
  assert.ok(loopWidth("a", edges) > textWidth("retry", 11.5));
});

test("pairRoutes pairs each edge with the route at the same index", () => {
  assert.deepEqual(pairRoutes(["x", "y"], ["r1"]), [
    { edge: "x", route: "r1" },
  ]);
});

test("textWidth counts a CJK character as wider than a Latin letter", () => {
  assert.ok(textWidth(String.fromCodePoint(0x4e2d), 10) > textWidth("a", 10));
});
