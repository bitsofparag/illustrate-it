import assert from "node:assert/strict";
import { test } from "node:test";
import { validateFlow } from "../skill/illustrate-it/src/flow/validate.mjs";
import {
  curvesOf,
  pointAlong,
  sampleCurves,
} from "../skill/illustrate-it/src/layout/curve.mjs";
import {
  labelBox,
  placeLabels,
} from "../skill/illustrate-it/src/layout/labels.mjs";
import { layoutGraph } from "../skill/illustrate-it/src/layout/layout.mjs";
import { measureCard } from "../skill/illustrate-it/src/render/shapes.mjs";
import { loadExample } from "./helpers.mjs";

const SCENE = { boxes: [], headers: [], width: 1000, height: 600 };

function trace(...points) {
  return {
    points: points.map(([x, y]) => ({ x, y })),
    loop: false,
    spot: null,
  };
}

const edge = (label, from = "a", to = "b") => ({ from, to, label });

function overlaps(a, b) {
  return (
    a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
  );
}

/** Returns true when the curve of the route passes through the box. */
function crossed(box, route, horizontal) {
  return sampleCurves(curvesOf(route, horizontal), 1).some(
    (point) =>
      point.x > box.x &&
      point.x < box.x + box.w &&
      point.y > box.y &&
      point.y < box.y + box.h,
  );
}

const boxOf = (text, route) => labelBox(text, route);

test("curvesOf returns one curve per segment that leaves and enters along the rank axis", () => {
  const route = trace([0, 0], [100, 40], [200, 40]);
  const [first, second] = curvesOf(route, true);
  assert.deepEqual(first, [
    { x: 0, y: 0 },
    { x: 50, y: 0 },
    { x: 50, y: 40 },
    { x: 100, y: 40 },
  ]);
  assert.equal(second.length, 4);
  const [down] = curvesOf(trace([0, 0], [40, 100]), false);
  assert.deepEqual(down.slice(1, 3), [
    { x: 0, y: 50 },
    { x: 40, y: 50 },
  ]);
});

test("curvesOf returns the four points of a loop as one curve", () => {
  const loop = { ...trace([0, 0], [0, -30], [36, -30], [36, 0]), loop: true };
  assert.deepEqual(curvesOf(loop, true), [loop.points]);
  assert.throws(() => curvesOf({ ...loop, points: [] }, true), /four points/);
});

test("pointAlong maps 0 to the first point, 1 to the last point, and 0.5 to the middle", () => {
  const curves = curvesOf(trace([0, 0], [100, 40], [300, 40]), true);
  assert.deepEqual(pointAlong(curves, 0), { x: 0, y: 0 });
  assert.deepEqual(pointAlong(curves, 1), { x: 300, y: 40 });
  assert.deepEqual(pointAlong(curves, 0.5), { x: 100, y: 40 });
  assert.deepEqual(pointAlong(curves, 0.25), { x: 50, y: 20 });
  assert.throws(() => pointAlong([], 0.5), /one curve/);
});

test("sampleCurves returns points that are at most the spacing apart", () => {
  const points = sampleCurves(curvesOf(trace([0, 0], [300, 200]), true), 4);
  assert.deepEqual(points[0], { x: 0, y: 0 });
  assert.deepEqual(points.at(-1), { x: 300, y: 200 });
  points.slice(1).forEach((point, index) => {
    const before = points[index];
    assert.ok(Math.hypot(point.x - before.x, point.y - before.y) <= 4.01);
  });
});

test("placeLabels centers the label above a flat line", () => {
  const [route] = placeLabels(
    [edge("calls")],
    [trace([100, 200], [300, 200])],
    SCENE,
    true,
  );
  assert.deepEqual(route.label, { x: 200, y: 195 });
  assert.equal(route.anchor, "middle");
  assert.equal(route.loop, false);
});

test("placeLabels keeps the label clear of its own steep curve", () => {
  for (const [from, to] of [
    [
      [100, 100],
      [220, 400],
    ],
    [
      [100, 400],
      [220, 100],
    ],
  ]) {
    const [route] = placeLabels(
      [edge("a long label")],
      [trace(from, to)],
      SCENE,
      true,
    );
    assert.equal(crossed(boxOf("a long label", route), route, true), false);
  }
});

test("placeLabels puts the label beside a line that runs down", () => {
  const [route] = placeLabels(
    [edge("calls")],
    [trace([200, 100], [200, 300])],
    SCENE,
    false,
  );
  assert.equal(route.anchor, "start");
  assert.ok(route.label.x > 200);
  assert.equal(crossed(boxOf("calls", route), route, false), false);
});

test("placeLabels moves a label away from a node box", () => {
  const blocker = { x: 150, y: 150, w: 100, h: 48 };
  const scene = { ...SCENE, boxes: [blocker] };
  const [route] = placeLabels(
    [edge("calls")],
    [trace([100, 200], [300, 200])],
    scene,
    true,
  );
  assert.equal(overlaps(boxOf("calls", route), blocker), false);
});

test("placeLabels moves a label away from a group label and from the canvas border", () => {
  const header = { x: 150, y: 180, w: 100, h: 18 };
  const flat = [trace([100, 200], [300, 200])];
  const [beside] = placeLabels(
    [edge("calls")],
    flat,
    { ...SCENE, headers: [header] },
    true,
  );
  assert.equal(overlaps(boxOf("calls", beside), header), false);
  const [inside] = placeLabels(
    [edge("calls")],
    [trace([100, 6], [300, 6])],
    SCENE,
    true,
  );
  assert.ok(boxOf("calls", inside).y >= 0);
});

test("placeLabels separates the labels of two edges that cross", () => {
  const edges = [edge("first label", "a", "b"), edge("second label", "c", "d")];
  const traces = [trace([100, 100], [300, 300]), trace([100, 300], [300, 100])];
  const routes = placeLabels(edges, traces, SCENE, true);
  const [first, second] = routes.map((route, index) =>
    boxOf(edges[index].label, route),
  );
  assert.equal(overlaps(first, second), false);
  for (const route of routes) {
    assert.equal(crossed(first, route, true), false);
    assert.equal(crossed(second, route, true), false);
  }
});

test("placeLabels keeps the fixed label position of a loop and treats it as taken", () => {
  const spot = { label: { x: 200, y: 195 }, anchor: "middle" };
  const loop = {
    ...trace([180, 240], [180, 210], [216, 210], [216, 240]),
    loop: true,
    spot,
  };
  const edges = [edge("calls"), edge("retry", "a", "a")];
  const [straight, looped] = placeLabels(
    edges,
    [trace([100, 200], [300, 200]), loop],
    SCENE,
    true,
  );
  assert.deepEqual([looped.label, looped.anchor], [spot.label, spot.anchor]);
  assert.equal(looped.loop, true);
  assert.equal(
    overlaps(boxOf("calls", straight), boxOf("retry", looped)),
    false,
  );
});

test("placeLabels returns a position for an edge without a label and reserves no room for it", () => {
  const edges = [edge("", "a", "b"), edge("calls", "c", "d")];
  const flat = trace([100, 200], [300, 200]);
  const [empty, labeled] = placeLabels(edges, [flat, flat], SCENE, true);
  assert.deepEqual(empty.label, { x: 200, y: 195 });
  assert.deepEqual(labeled.label, { x: 200, y: 195 });
});

test("layoutGraph keeps each label of the flow example clear of nodes, labels, and its own curve", async () => {
  const flow = validateFlow(await loadExample("flow")).value;
  const nodes = flow.nodes.map((node) => ({
    id: node.id,
    group: node.group,
    ...measureCard(node.label, node.note),
  }));
  const layout = layoutGraph({ ...flow, nodes });
  const labels = layout.routes.map((route, index) =>
    boxOf(flow.edges[index].label, route),
  );
  labels.forEach((box, index) => {
    for (const node of nodes)
      assert.equal(
        overlaps(box, layout.boxes.get(node.id)),
        false,
        flow.edges[index].label,
      );
    for (const other of labels.slice(index + 1))
      assert.equal(overlaps(box, other), false, flow.edges[index].label);
    assert.equal(
      crossed(box, layout.routes[index], true),
      false,
      flow.edges[index].label,
    );
  });
});
