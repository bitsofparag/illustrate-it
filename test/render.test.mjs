import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { buildDrawing } from "../skill/illustrate-it/src/diagrams.mjs";
import { renderHtml } from "../skill/illustrate-it/src/render/html.mjs";
import { renderSvg } from "../skill/illustrate-it/src/render/svg.mjs";
import { escapeXml } from "../skill/illustrate-it/src/render/text.mjs";
import { TYPES, loadExample, minimal } from "./helpers.mjs";

function render(input) {
  const result = buildDrawing(input);
  assert.equal(result.ok, true, JSON.stringify(result.problems));
  return {
    html: renderHtml(result.value, renderSvg(result.value, false), "0.0.0"),
    svg: renderSvg(result.value, true),
  };
}

const HOSTILE = "<script>alert(1)</script>\"'&";
const TAG = "</text><script>x</script>";
const ATTRIBUTE = '" onload="alert(1)';
const title = "</title><script>x</script>";

// Each document puts markup characters into every text field of its type.
const HOSTILE_DOCUMENTS = {
  flow: {
    ...minimal("flow"),
    title,
    groups: [{ id: "g", label: "</svg><script>" }],
    nodes: [
      { id: "a", label: HOSTILE, note: ATTRIBUTE, group: "g" },
      { id: "b", label: "</style><img src=x onerror=alert(1)>" },
    ],
    edges: [{ from: "a", to: "b", label: "<b>" }],
  },
  sequence: {
    ...minimal("sequence"),
    title,
    participants: [{ id: "a", label: HOSTILE }],
    messages: [
      { from: "a", to: "a", label: TAG },
      { from: "a", to: "a", label: ATTRIBUTE },
    ],
  },
  state: {
    ...minimal("state"),
    title,
    states: [{ id: "a", label: HOSTILE, note: ATTRIBUTE, kind: "final" }],
    transitions: [{ from: "a", to: "a", label: TAG }],
  },
  erd: {
    ...minimal("erd"),
    title,
    entities: [
      { id: "a", label: HOSTILE, fields: [{ name: TAG, type: ATTRIBUTE }] },
    ],
    relations: [{ from: "a", to: "a", label: "<img src=x>" }],
  },
};

test("escapeXml replaces the five markup characters", () => {
  assert.equal(
    escapeXml(HOSTILE),
    "&lt;script&gt;alert(1)&lt;/script&gt;&quot;&#39;&amp;",
  );
});

for (const type of TYPES) {
  test(`${type} output holds hostile text only in escaped form`, () => {
    for (const output of Object.values(render(HOSTILE_DOCUMENTS[type]))) {
      assert.doesNotMatch(output, /<script|<img|<b>|" onload=/i);
      assert.match(output, /&lt;script&gt;/);
      assert.match(output, /&quot; onload=&quot;/);
    }
  });

  test(`the ${type} HTML page holds no script, no event handler, and no URL`, async () => {
    const { html } = render(await loadExample(type));
    assert.doesNotMatch(
      html,
      /<script|javascript:|\son[a-z]+\s*=|https?:|\/\/|<link|<iframe|<object|<embed|<foreignObject|@import|url\((?!#(arrow|one|many)\))/i,
    );
    assert.doesNotMatch(html, /\sstyle=|\shref=|\ssrc=/);
    assert.doesNotMatch(html, /NaN|undefined|Infinity/);
  });

  test(`the ${type} HTML page carries the hash of its one style element`, async () => {
    const { html } = render(await loadExample(type));
    const styles = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)];
    assert.equal(styles.length, 1);
    const hash = createHash("sha256").update(styles[0][1]).digest("base64");
    const policy = `content="default-src 'none'; style-src 'sha256-${hash}'; base-uri 'none'; form-action 'none'"`;
    assert.ok(html.includes(policy));
  });

  test(`the standalone ${type} SVG declares the namespace and embeds CSS that is valid XML text`, async () => {
    const { svg } = render(await loadExample(type));
    assert.ok(
      svg.startsWith('<svg class="diagram" xmlns="http://www.w3.org/2000/svg"'),
    );
    const css = svg.match(/<style>([\s\S]*?)<\/style>/)[1];
    assert.doesNotMatch(css, /[<>&]/);
    assert.equal([...svg.matchAll(/https?:/g)].length, 1);
    assert.ok(svg.endsWith("</svg>"));
  });
}

test("each marker that a drawing references is defined once in the SVG", async () => {
  for (const type of TYPES) {
    const { svg } = render(await loadExample(type));
    const used = new Set(
      [...svg.matchAll(/url\(#([a-z]+)\)/g)].map((match) => match[1]),
    );
    assert.ok(used.size > 0, type);
    for (const id of used) {
      assert.equal(svg.split(`<marker id="${id}"`).length, 2, `${type} ${id}`);
    }
  }
});

test("the legend lists the kinds of the drawing and is empty for a type without kinds", async () => {
  const flow = render(minimal("flow")).html;
  assert.match(flow, /swatch kind-service/);
  assert.doesNotMatch(flow, /swatch kind-store/);
  assert.match(render(await loadExample("sequence")).html, /swatch kind-queue/);
  assert.match(render(minimal("state")).html, /<ul class="legend"><\/ul>/);
});
