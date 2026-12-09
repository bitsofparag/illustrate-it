import {
  readChoice,
  readDirection,
  readFilledList,
  readHeader,
  readId,
  readList,
  readOptionalText,
  readText,
  rejectUnknownKeys,
} from "../fields.mjs";
import { checkEnds, checkReference, collectUniqueIds } from "../references.mjs";
import { fail, ok } from "../result.mjs";

/** @import { Fields } from '../fields.mjs' */
/** @import { Problem, Result } from '../result.mjs' */

/**
 * @typedef {{ id: string, label: string, note: string, final: boolean }} State
 * @typedef {{ from: string, to: string, label: string }} Transition
 * @typedef {{ title: string, direction: 'right' | 'down', start: string, states: State[], transitions: Transition[] }} StateMachine
 */

export const LIMITS = Object.freeze({ states: 100, transitions: 300 });
const KEYS = ["direction", "start", "states", "transitions"];
const STATE_KINDS = /** @type {const} */ (["normal", "final"]);

/**
 * @param {Fields} item
 * @param {string} path
 * @param {Problem[]} problems
 * @returns {State}
 */
function readState(item, path, problems) {
  rejectUnknownKeys(item, ["id", "label", "note", "kind"], path, problems);
  const kind = readChoice(
    item.kind,
    STATE_KINDS,
    "normal",
    `${path}.kind`,
    problems,
  );
  return {
    id: readId(item.id, `${path}.id`, problems),
    label: readText(item.label, `${path}.label`, 40, problems),
    note: readOptionalText(item.note, `${path}.note`, 56, problems),
    final: kind === "final",
  };
}

/**
 * @param {Fields} item
 * @param {string} path
 * @param {Problem[]} problems
 * @returns {Transition}
 */
function readTransition(item, path, problems) {
  rejectUnknownKeys(item, ["from", "to", "label"], path, problems);
  return {
    from: readId(item.from, `${path}.from`, problems),
    to: readId(item.to, `${path}.to`, problems),
    label: readOptionalText(item.label, `${path}.label`, 32, problems),
  };
}

/**
 * Converts untrusted parsed JSON into a StateMachine.
 * @param {Fields} input
 * @returns {Result<StateMachine>}
 */
export function validateState(input) {
  /** @type {Problem[]} */
  const problems = [];
  const { transitions = [] } = input;
  /** @type {StateMachine} */
  const machine = {
    title: readHeader(input, KEYS, problems),
    direction: readDirection(input, problems),
    start: readId(input.start, "$.start", problems),
    states: readFilledList(
      input.states,
      "$.states",
      LIMITS.states,
      readState,
      problems,
    ),
    transitions: readList(
      transitions,
      "$.transitions",
      LIMITS.transitions,
      readTransition,
      problems,
    ),
  };
  const ids = collectUniqueIds(machine.states, "$.states", problems);
  checkReference(machine.start, ids, "$.start", problems);
  checkEnds(machine.transitions, ids, "$.transitions", problems);
  return problems.length > 0 ? fail("VALIDATION_ERROR", problems) : ok(machine);
}
