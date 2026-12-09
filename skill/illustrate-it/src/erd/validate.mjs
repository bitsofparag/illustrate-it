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
import { checkEnds, collectUniqueIds } from "../references.mjs";
import { fail, ok, problem } from "../result.mjs";

/** @import { Fields } from '../fields.mjs' */
/** @import { Problem, Result } from '../result.mjs' */

export const LIMITS = Object.freeze({
  entities: 60,
  fields: 40,
  relations: 150,
});
const KEYS = ["direction", "entities", "relations"];
export const FIELD_KEYS = /** @type {const} */ ([
  "none",
  "pk",
  "fk",
  "pk+fk",
  "unique",
]);
export const RELATION_KINDS = /** @type {const} */ ([
  "one-to-many",
  "one-to-one",
  "many-to-one",
  "many-to-many",
]);

/**
 * @typedef {{ name: string, type: string, key: (typeof FIELD_KEYS)[number] }} Field
 * @typedef {{ id: string, label: string, fields: Field[] }} Entity
 * @typedef {{ from: string, to: string, label: string, kind: (typeof RELATION_KINDS)[number] }} Relation
 * @typedef {{ title: string, direction: 'right' | 'down', entities: Entity[], relations: Relation[] }} Erd
 */

/**
 * @param {Fields} item
 * @param {string} path
 * @param {Problem[]} problems
 * @returns {Field}
 */
function readField(item, path, problems) {
  rejectUnknownKeys(item, ["name", "type", "key"], path, problems);
  return {
    name: readText(item.name, `${path}.name`, 40, problems),
    type: readOptionalText(item.type, `${path}.type`, 32, problems),
    key: readChoice(item.key, FIELD_KEYS, "none", `${path}.key`, problems),
  };
}

/**
 * @param {Fields} item
 * @param {string} path
 * @param {Problem[]} problems
 * @returns {Entity}
 */
function readEntity(item, path, problems) {
  rejectUnknownKeys(item, ["id", "label", "fields"], path, problems);
  const id = readId(item.id, `${path}.id`, problems);
  const { fields = [] } = item;
  return {
    id,
    label:
      item.label === undefined
        ? id
        : readText(item.label, `${path}.label`, 48, problems),
    fields: readList(
      fields,
      `${path}.fields`,
      LIMITS.fields,
      readField,
      problems,
    ),
  };
}

/**
 * @param {Fields} item
 * @param {string} path
 * @param {Problem[]} problems
 * @returns {Relation}
 */
function readRelation(item, path, problems) {
  rejectUnknownKeys(item, ["from", "to", "label", "kind"], path, problems);
  return {
    from: readId(item.from, `${path}.from`, problems),
    to: readId(item.to, `${path}.to`, problems),
    label: readOptionalText(item.label, `${path}.label`, 32, problems),
    kind: readChoice(
      item.kind,
      RELATION_KINDS,
      "one-to-many",
      `${path}.kind`,
      problems,
    ),
  };
}

/**
 * @param {Entity[]} entities
 * @param {Problem[]} problems
 */
function checkFieldNames(entities, problems) {
  entities.forEach((entity, index) => {
    /** @type {Set<string>} */
    const seen = new Set();
    entity.fields.forEach((field, position) => {
      if (field.name !== "" && seen.has(field.name)) {
        const path = `$.entities[${index}].fields[${position}].name`;
        const message = `The entity has two fields with the name "${field.name}".`;
        problems.push(problem("erd/duplicate-field", path, message));
      }
      seen.add(field.name);
    });
  });
}

/**
 * Converts untrusted parsed JSON into an Erd.
 * @param {Fields} input
 * @returns {Result<Erd>}
 */
export function validateErd(input) {
  /** @type {Problem[]} */
  const problems = [];
  const { relations = [] } = input;
  /** @type {Erd} */
  const erd = {
    title: readHeader(input, KEYS, problems),
    direction: readDirection(input, problems),
    entities: readFilledList(
      input.entities,
      "$.entities",
      LIMITS.entities,
      readEntity,
      problems,
    ),
    relations: readList(
      relations,
      "$.relations",
      LIMITS.relations,
      readRelation,
      problems,
    ),
  };
  const ids = collectUniqueIds(erd.entities, "$.entities", problems);
  checkEnds(erd.relations, ids, "$.relations", problems);
  checkFieldNames(erd.entities, problems);
  return problems.length > 0 ? fail("VALIDATION_ERROR", problems) : ok(erd);
}
