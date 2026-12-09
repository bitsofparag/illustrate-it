// Code point ranges that a monospace font draws at double width: CJK, Hangul, fullwidth forms, emoji.
const WIDE_RANGES = [
  [0x1100, 0x115f],
  [0x2e80, 0xa4cf],
  [0xac00, 0xd7a3],
  [0xf900, 0xfaff],
  [0xfe30, 0xfe4f],
  [0xff00, 0xff60],
  [0xffe0, 0xffe6],
  [0x1f300, 0x1faff],
  [0x20000, 0x3fffd],
];
const NARROW_ADVANCE = 0.62;

/** @param {number} code */
function isWide(code) {
  return WIDE_RANGES.some(
    ([low, high]) =>
      low !== undefined && high !== undefined && code >= low && code <= high,
  );
}

/** @type {Record<string, string>} */
const ENTITIES = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/**
 * Escapes text for an XML or HTML text node and for a quoted attribute value.
 * @param {string} text
 * @returns {string}
 */
export function escapeXml(text) {
  return text.replace(/[&<>"']/g, (character) => ENTITIES[character] ?? "");
}

/**
 * Estimates rendered width. The diagram uses a monospace font, so each narrow glyph has one advance.
 * @param {string} text
 * @param {number} fontSize
 * @returns {number}
 */
export function textWidth(text, fontSize) {
  let advance = 0;
  for (const character of text)
    advance += isWide(character.codePointAt(0) ?? 0) ? 1 : NARROW_ADVANCE;
  return advance * fontSize;
}

/**
 * @param {number} value
 * @returns {string}
 */
export function fixed(value) {
  return String(Math.round(value * 10) / 10);
}
