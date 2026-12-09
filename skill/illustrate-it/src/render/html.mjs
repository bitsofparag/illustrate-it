import { createHash } from "node:crypto";
import { KINDS } from "../flow/validate.mjs";
import { escapeXml } from "./text.mjs";
import { pageCss } from "./theme.mjs";

/** @import { Flow } from '../flow/validate.mjs' */

/**
 * The policy allows one style element, identified by its hash. It allows no script and no network load.
 * @param {string} css
 * @returns {string}
 */
export function contentSecurityPolicy(css) {
  const hash = createHash("sha256").update(css).digest("base64");
  return `default-src 'none'; style-src 'sha256-${hash}'; base-uri 'none'; form-action 'none'`;
}

/** @param {Flow} flow */
function legendMarkup(flow) {
  const used = KINDS.filter((kind) =>
    flow.nodes.some((node) => node.kind === kind),
  );
  const items = used.map(
    (kind) => `<li><span class="swatch kind-${kind}"></span>${kind}</li>`,
  );
  return `<ul class="legend">${items.join("")}</ul>`;
}

/**
 * Returns one static HTML page. The page holds no script element and no URL.
 * @param {Flow} flow
 * @param {string} svg - inline SVG markup from renderSvg(flow, layout, false).
 * @param {string} version
 * @returns {string}
 */
export function renderHtml(flow, svg, version) {
  const css = pageCss();
  const title = escapeXml(flow.title);
  return [
    "<!doctype html>",
    '<html lang="en">',
    "<head>",
    '<meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="${contentSecurityPolicy(css)}">`,
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="referrer" content="no-referrer">',
    `<title>${title}</title>`,
    `<style>${css}</style>`,
    "</head>",
    "<body>",
    `<header><h1>${title}</h1>`,
    '<input class="flip" id="flip" type="checkbox"><label class="flip-label" for="flip">Switch theme</label></header>',
    `<main>${svg}</main>`,
    `<footer>${legendMarkup(flow)}<span>illustrate-it ${escapeXml(version)}. Static page: no script, no network request.</span></footer>`,
    "</body>",
    "</html>",
    "",
  ].join("\n");
}
