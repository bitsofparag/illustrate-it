import {
  readChoice,
  readFilledList,
  readHeader,
  readId,
  readText,
  rejectUnknownKeys,
} from "../fields.mjs";
import { KINDS } from "../kinds.mjs";
import { checkEnds, collectUniqueIds } from "../references.mjs";
import { fail, ok } from "../result.mjs";

/** @import { Fields } from '../fields.mjs' */
/** @import { NodeKind } from '../kinds.mjs' */
/** @import { Problem, Result } from '../result.mjs' */

/**
 * A Message from a participant to the same participant is a step inside that participant.
 * @typedef {{ id: string, label: string, kind: NodeKind }} Participant
 * @typedef {{ from: string, to: string, label: string, dashed: boolean }} Message
 * @typedef {{ title: string, participants: Participant[], messages: Message[] }} Sequence
 */

export const LIMITS = Object.freeze({ participants: 20, messages: 200 });
const KEYS = ["participants", "messages"];
const LINES = /** @type {const} */ (["solid", "dashed"]);

/**
 * @param {Fields} item
 * @param {string} path
 * @param {Problem[]} problems
 * @returns {Participant}
 */
function readParticipant(item, path, problems) {
  rejectUnknownKeys(item, ["id", "label", "kind"], path, problems);
  return {
    id: readId(item.id, `${path}.id`, problems),
    label: readText(item.label, `${path}.label`, 40, problems),
    kind: readChoice(item.kind, KINDS, "service", `${path}.kind`, problems),
  };
}

/**
 * @param {Fields} item
 * @param {string} path
 * @param {Problem[]} problems
 * @returns {Message}
 */
function readMessage(item, path, problems) {
  rejectUnknownKeys(item, ["from", "to", "label", "line"], path, problems);
  const line = readChoice(item.line, LINES, "solid", `${path}.line`, problems);
  return {
    from: readId(item.from, `${path}.from`, problems),
    to: readId(item.to, `${path}.to`, problems),
    label: readText(item.label, `${path}.label`, 48, problems),
    dashed: line === "dashed",
  };
}

/**
 * Converts untrusted parsed JSON into a Sequence.
 * @param {Fields} input
 * @returns {Result<Sequence>}
 */
export function validateSequence(input) {
  /** @type {Problem[]} */
  const problems = [];
  /** @type {Sequence} */
  const sequence = {
    title: readHeader(input, KEYS, problems),
    participants: readFilledList(
      input.participants,
      "$.participants",
      LIMITS.participants,
      readParticipant,
      problems,
    ),
    messages: readFilledList(
      input.messages,
      "$.messages",
      LIMITS.messages,
      readMessage,
      problems,
    ),
  };
  const ids = collectUniqueIds(
    sequence.participants,
    "$.participants",
    problems,
  );
  checkEnds(sequence.messages, ids, "$.messages", problems);
  return problems.length > 0
    ? fail("VALIDATION_ERROR", problems)
    : ok(sequence);
}
