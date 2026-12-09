import { problem } from "./result.mjs";

/** @import { Problem } from './result.mjs' */

/** @typedef {Record<string, unknown>} Fields */

// XML 1.0 forbids most control characters, and a line break inside a label breaks the text layout.
const ID = /^[a-z][a-z0-9_-]{0,39}$/;
const UNSAFE_CODE_POINTS = [0x2028, 0x2029, 0xfffe, 0xffff];

/** @param {string} text */
function hasUnsafeCharacter(text) {
  for (const character of text) {
    const code = character.codePointAt(0) ?? 0;
    if (
      code < 0x20 ||
      (code >= 0x7f && code <= 0x9f) ||
      UNSAFE_CODE_POINTS.includes(code)
    )
      return true;
  }
  return false;
}

/**
 * @param {unknown} value
 * @returns {value is Fields}
 */
export function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * @param {Fields} record
 * @param {readonly string[]} allowed
 * @param {string} path
 * @param {Problem[]} problems
 */
export function rejectUnknownKeys(record, allowed, path, problems) {
  for (const key of Object.keys(record)) {
    if (allowed.includes(key)) continue;
    const message = `This key is not allowed here. Allowed keys: ${allowed.join(", ")}.`;
    problems.push(
      problem("input/unknown-key", `${path}.${key.slice(0, 40)}`, message),
    );
  }
}

/**
 * @param {unknown} value
 * @param {string} path
 * @param {number} max
 * @param {Problem[]} problems
 * @returns {string}
 */
export function readText(value, path, max, problems) {
  if (typeof value !== "string") {
    problems.push(
      problem("input/not-text", path, "The value must be a string."),
    );
    return "";
  }
  const text = value.trim();
  const length = [...text].length;
  if (length === 0 || length > max) {
    problems.push(
      problem(
        "input/text-length",
        path,
        `The text must have 1 to ${max} characters. It has ${length}.`,
      ),
    );
  }
  if (hasUnsafeCharacter(text) || !text.isWellFormed()) {
    const message =
      "The text contains a control character, a line break, or an unpaired surrogate.";
    problems.push(problem("input/text-characters", path, message));
  }
  return text;
}

/**
 * @param {unknown} value
 * @param {string} path
 * @param {number} max
 * @param {Problem[]} problems
 * @returns {string}
 */
export function readOptionalText(value, path, max, problems) {
  return value === undefined ? "" : readText(value, path, max, problems);
}

/**
 * @param {unknown} value
 * @param {string} path
 * @param {Problem[]} problems
 * @returns {string}
 */
export function readId(value, path, problems) {
  if (typeof value === "string" && ID.test(value)) return value;
  problems.push(
    problem("input/bad-id", path, "An id must match ^[a-z][a-z0-9_-]{0,39}$."),
  );
  return "";
}

/**
 * @template {string} T
 * @param {unknown} value
 * @param {readonly T[]} choices
 * @param {T} fallback
 * @param {string} path
 * @param {Problem[]} problems
 * @returns {T}
 */
export function readChoice(value, choices, fallback, path, problems) {
  if (value === undefined) return fallback;
  const found = choices.find((choice) => choice === value);
  if (found !== undefined) return found;
  problems.push(
    problem(
      "input/bad-choice",
      path,
      `The value must be one of: ${choices.join(", ")}.`,
    ),
  );
  return fallback;
}

/**
 * @template T
 * @param {unknown} value
 * @param {string} path
 * @param {number} max
 * @param {(item: Fields, path: string, problems: Problem[]) => T} readItem
 * @param {Problem[]} problems
 * @returns {T[]}
 */
export function readList(value, path, max, readItem, problems) {
  if (!Array.isArray(value)) {
    problems.push(
      problem("input/not-list", path, "The value must be a JSON array."),
    );
    return [];
  }
  if (value.length > max) {
    problems.push(
      problem(
        "input/too-many",
        path,
        `The list holds ${value.length} items. The limit is ${max}.`,
      ),
    );
    return [];
  }
  return value.flatMap((item, index) => {
    const itemPath = `${path}[${index}]`;
    if (isRecord(item)) return [readItem(item, itemPath, problems)];
    problems.push(
      problem(
        "input/not-object",
        itemPath,
        "Each list item must be a JSON object.",
      ),
    );
    return [];
  });
}

/**
 * @template T
 * @param {unknown} value
 * @param {string} path
 * @param {number} max
 * @param {(item: Fields, path: string, problems: Problem[]) => T} readItem
 * @param {Problem[]} problems
 * @returns {T[]}
 */
export function readFilledList(value, path, max, readItem, problems) {
  if (Array.isArray(value) && value.length === 0) {
    const message = "The list needs at least one item.";
    problems.push(problem("input/empty-list", path, message));
  }
  return readList(value, path, max, readItem, problems);
}

/**
 * Checks the keys that every diagram type shares. Returns the title.
 * @param {Fields} input
 * @param {readonly string[]} keys - the keys of one diagram type.
 * @param {Problem[]} problems
 * @returns {string}
 */
export function readHeader(input, keys, problems) {
  rejectUnknownKeys(
    input,
    ["type", "version", "title", ...keys],
    "$",
    problems,
  );
  if (input.version !== 1) {
    const message = "The version must be the number 1.";
    problems.push(problem("input/bad-version", "$.version", message));
  }
  return readText(input.title, "$.title", 80, problems);
}

const DIRECTIONS = /** @type {const} */ (["right", "down"]);

/**
 * Reads the optional direction key of a document. Ranks advance to the right by default.
 * @param {Fields} input
 * @param {Problem[]} problems
 * @returns {(typeof DIRECTIONS)[number]}
 */
export function readDirection(input, problems) {
  return readChoice(
    input.direction,
    DIRECTIONS,
    "right",
    "$.direction",
    problems,
  );
}
