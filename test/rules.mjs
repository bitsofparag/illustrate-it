// The rules that every shipped source file must meet. policy.test.mjs applies them to the skill package.
// agensi.test.mjs applies them to each script of the Agensi package.

export const ALLOWED_BUILTINS = [
  "node:crypto",
  "node:fs",
  "node:fs/promises",
  "node:path",
];

export const BANNED_APIS = [
  /\bfetch\s*\(/,
  /\bXMLHttpRequest\b/,
  /\bWebSocket\b/,
  /\bEventSource\b/,
  /\beval\s*\(/,
  /\bnew\s+Function\b/,
  /\bimport\s*\(/,
  /\brequire\s*\(/,
  /\bprocess\.(env|binding|dlopen|kill|chdir)\b/,
  /\bchild_process\b/,
  /\bhomedir\b/,
];

export const MAX_LINE_LENGTH = 400;

// The SVG renderer writes this namespace into a standalone SVG file. A browser does not load it.
const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

/** Returns the module specifier of each import in the text. */
export function importsOf(text) {
  const pattern = /(?:\bfrom\s+|\bimport\s+|\bimport\s*\(\s*)['"]([^'"]+)['"]/g;
  return [...text.matchAll(pattern)].map((match) => match[1]);
}

/** Returns each web address in the text, except the SVG namespace. */
export function webAddressesIn(text) {
  const pattern = /(?:https?:\/\/|\bwww\.)[^\s"'`)>\]]*/g;
  return [...text.matchAll(pattern)]
    .map((match) => match[0])
    .filter((address) => address !== SVG_NAMESPACE);
}
