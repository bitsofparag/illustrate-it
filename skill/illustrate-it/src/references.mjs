import { problem } from "./result.mjs";

/** @import { Problem } from './result.mjs' */

/**
 * @param {{ id: string }[]} items
 * @param {string} path
 * @param {Problem[]} problems
 * @returns {Set<string>}
 */
export function collectUniqueIds(items, path, problems) {
  /** @type {Set<string>} */
  const seen = new Set();
  items.forEach((item, index) => {
    if (item.id === "") return;
    if (seen.has(item.id)) {
      const message = `The id "${item.id}" is used twice in ${path}.`;
      problems.push(
        problem("input/duplicate-id", `${path}[${index}].id`, message),
      );
    }
    seen.add(item.id);
  });
  return seen;
}

/**
 * @param {string} id
 * @param {Set<string>} ids
 * @param {string} path
 * @param {Problem[]} problems
 */
export function checkReference(id, ids, path, problems) {
  if (id === "" || ids.has(id)) return;
  const message = `No item has the id "${id}".`;
  problems.push(problem("input/unknown-id", path, message));
}

/**
 * Checks the from and to fields of each link against the known ids.
 * @param {{ from: string, to: string }[]} links
 * @param {Set<string>} ids
 * @param {string} path
 * @param {Problem[]} problems
 */
export function checkEnds(links, ids, path, problems) {
  links.forEach((link, index) => {
    checkReference(link.from, ids, `${path}[${index}].from`, problems);
    checkReference(link.to, ids, `${path}[${index}].to`, problems);
  });
}
