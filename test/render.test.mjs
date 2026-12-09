import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { validateFlow } from "../skill/illustrate-it/src/flow/validate.mjs";
import { layoutFlow } from "../skill/illustrate-it/src/layout/layout.mjs";
import { renderHtml } from "../skill/illustrate-it/src/render/html.mjs";
import { renderSvg } from "../skill/illustrate-it/src/render/svg.mjs";
import { escapeXml } from "../skill/illustrate-it/src/render/text.mjs";
import { flowWith, loadExample } from "./helpers.mjs";

function render(input) {
  const flow = validateFlow(input).value;
  const layout = layoutFlow(flow);
  return {
    html: renderHtml(flow, renderSvg(flow, layout, false), "0.0.0"),
    svg: renderSvg(flow, layout, true),
  };
}

const HOSTILE = "<script>alert(1)</script>\"'&";

test("escapeXml replaces the five markup characters", () => {
  assert.equal(
    escapeXml(HOSTILE),
    "&lt;script&gt;alert(1)&lt;/script&gt;&quot;&#39;&amp;",
  );
});

test("render output holds hostile text only in escaped form", () => {
  const nodes = [
    { id: "a", label: HOSTILE, note: '" onload="alert(1)' },
    { id: "b", label: "</style><img src=x onerror=alert(1)>" },
  ];
  const groups = [{ id: "g", label: "</svg><script>" }];
  const input = flowWith({
    title: "</title><script>x</script>",
    nodes,
    groups,
    edges: [{ from: "a", to: "b", label: "<b>" }],
  });
  for (const output of Object.values(render(input))) {
    assert.doesNotMatch(output, /<script|<img|<b>|" onload=/i);
    assert.match(output, /&lt;script&gt;/);
  }
});

test("the HTML page holds no script, no event handler, and no URL", async () => {
  const { html } = render(await loadExample());
  assert.doesNotMatch(
    html,
    /<script|javascript:|\son[a-z]+\s*=|https?:|\/\/|<link|<iframe|<object|<embed|@import|url\((?!#arrow\))/i,
  );
});

test("the content security policy carries the hash of the one style element", async () => {
  const { html } = render(await loadExample());
  const styles = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)];
  assert.equal(styles.length, 1);
  const hash = createHash("sha256").update(styles[0][1]).digest("base64");
  assert.ok(
    html.includes(
      `content="default-src 'none'; style-src 'sha256-${hash}'; base-uri 'none'; form-action 'none'"`,
    ),
  );
  assert.doesNotMatch(html, /\sstyle=/);
});

test("the standalone SVG declares the namespace and embeds CSS that is valid XML text", async () => {
  const { svg } = render(await loadExample());
  assert.ok(
    svg.startsWith('<svg class="diagram" xmlns="http://www.w3.org/2000/svg"'),
  );
  const css = svg.match(/<style>([\s\S]*?)<\/style>/)[1];
  assert.doesNotMatch(css, /[<>&]/);
  assert.equal([...svg.matchAll(/https?:/g)].length, 1);
});

test("render output has one element per node, edge, and group", async () => {
  const { svg } = render(await loadExample());
  assert.equal([...svg.matchAll(/class="node /g)].length, 8);
  assert.equal([...svg.matchAll(/class="edge( dashed)?"/g)].length, 8);
  assert.equal([...svg.matchAll(/class="zone"/g)].length, 3);
  assert.doesNotMatch(svg, /NaN|undefined|Infinity/);
});

test("render output is identical for identical input", async () => {
  const example = await loadExample();
  assert.deepEqual(render(example), render(example));
});

test("the legend lists only the node kinds that the flow uses", () => {
  const { html } = render(flowWith({}));
  assert.match(html, /swatch kind-service/);
  assert.doesNotMatch(html, /swatch kind-store/);
});
