// Each string holds only CSS that is valid inside an XML text node: no "<", no ">", no "&".
const LIGHT =
  "--paper:#f6f5f0;--card:#ffffff;--ink:#1c1b19;--muted:#6a665e;--line:#8a857b;--rule:#d8d4ca;--zone:#eeebe2;" +
  "--service:#2f6fde;--store:#17936a;--queue:#c0780a;--actor:#b0468f;--external:#77736b;";
const DARK =
  "--paper:#14151a;--card:#1e2028;--ink:#ecebe7;--muted:#9c9aa3;--line:#807e89;--rule:#343640;--zone:#1a1c23;" +
  "--service:#6ea0ff;--store:#4fd1a1;--queue:#f0b04c;--actor:#e383c4;--external:#9c9aa3;";
const FONT =
  'ui-monospace,"SF Mono",Menlo,Consolas,"DejaVu Sans Mono",monospace';

const DIAGRAM = [
  `.diagram{font-family:${FONT}}`,
  ".paper{fill:var(--paper)}",
  ".zone{fill:var(--zone);stroke:var(--rule);stroke-width:1}",
  ".zone-label{font-size:11px;letter-spacing:.08em;text-transform:uppercase;fill:var(--muted)}",
  ".edge{fill:none;stroke:var(--line);stroke-width:1.4}",
  ".edge.dashed{stroke-dasharray:6 5}",
  ".arrowhead{fill:var(--line)}",
  ".edge-label{font-size:11.5px;text-anchor:middle;fill:var(--muted);" +
    "paint-order:stroke;stroke:var(--paper);stroke-width:5px;stroke-linejoin:round}",
  ".card{fill:var(--card);stroke:var(--rule);stroke-width:1.2}",
  ".kind-external .card{stroke:var(--line);stroke-dasharray:5 4}",
  ".label{font-size:14px;font-weight:600;fill:var(--ink)}",
  ".note{font-size:12px;fill:var(--muted)}",
  ".kind-service .dot{fill:var(--service)}",
  ".kind-store .dot{fill:var(--store)}",
  ".kind-queue .dot{fill:var(--queue)}",
  ".kind-actor .dot{fill:var(--actor)}",
  ".kind-external .dot{fill:var(--external)}",
  ".anchor-start{text-anchor:start}",
  ".anchor-end{text-anchor:end}",
  ".centered{text-anchor:middle}",
  ".tick{fill:none;stroke:var(--line);stroke-width:1.2}",
  ".lifeline{fill:none;stroke:var(--rule);stroke-width:1.4;stroke-dasharray:3 5}",
  ".ring{fill:none;stroke:var(--rule);stroke-width:1.2}",
  ".start-dot{fill:var(--ink)}",
  ".rule{fill:none;stroke:var(--rule);stroke-width:1}",
  ".key{font-size:10px;font-weight:600;letter-spacing:.06em;fill:var(--service)}",
  ".field{font-size:13px;fill:var(--ink)}",
  ".type{font-size:12px;fill:var(--muted);text-anchor:end}",
].join("\n");

const PAGE = [
  `:root{${LIGHT}color-scheme:light dark}`,
  `@media (prefers-color-scheme:dark){:root:not(:has(#flip:checked)){${DARK}}}`,
  `@media (prefers-color-scheme:light){:root:has(#flip:checked){${DARK}}}`,
  "*{box-sizing:border-box}",
  `body{margin:0;background:var(--paper);color:var(--ink);font-family:${FONT}}`,
  "header{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:18px 28px;" +
    "border-bottom:1px solid var(--rule)}",
  "h1{margin:0;font-size:16px;font-weight:600}",
  ".flip{position:absolute;opacity:0}",
  ".flip-label{cursor:pointer;font-size:12px;color:var(--muted);border:1px solid var(--rule);" +
    "border-radius:999px;padding:5px 12px;white-space:nowrap}",
  ".flip:focus-visible+.flip-label{outline:2px solid var(--service);outline-offset:2px}",
  "main{overflow:auto;padding:8px 28px 20px}",
  "main svg{display:block;margin:0 auto}",
  "footer{display:flex;flex-wrap:wrap;justify-content:space-between;gap:12px;padding:14px 28px;" +
    "border-top:1px solid var(--rule);font-size:12px;color:var(--muted)}",
  ".legend{display:flex;flex-wrap:wrap;gap:16px;margin:0;padding:0;list-style:none}",
  ".legend li{display:flex;align-items:center;gap:6px}",
  ".swatch{width:8px;height:8px;border-radius:50%}",
  ".swatch.kind-service{background:var(--service)}",
  ".swatch.kind-store{background:var(--store)}",
  ".swatch.kind-queue{background:var(--queue)}",
  ".swatch.kind-actor{background:var(--actor)}",
  ".swatch.kind-external{background:var(--external)}",
].join("\n");

/** CSS for an SVG file that is opened without a host page. */
export function standaloneCss() {
  return `.diagram{${LIGHT}}\n@media (prefers-color-scheme:dark){.diagram{${DARK}}}\n${DIAGRAM}`;
}

/** CSS for the HTML page. The page defines the color variables on :root, and the inline SVG inherits them. */
export function pageCss() {
  return `${PAGE}\n${DIAGRAM}`;
}
