import { isRecord } from "./fields.mjs";
import { fail, ok, problem } from "./result.mjs";

/** @import { Fields } from './fields.mjs' */
/** @import { Drawing } from './render/svg.mjs' */
/** @import { Result } from './result.mjs' */

/**
 * A Build converts untrusted parsed JSON into a Drawing.
 * A TypeBuild does the same for a JSON object of one diagram type.
 * @typedef {(input: unknown) => Result<Drawing>} Build
 * @typedef {(input: Fields) => Result<Drawing>} TypeBuild
 */

/**
 * @template Model
 * @param {(input: Fields) => Result<Model>} validate
 * @param {(model: Model) => Drawing} draw
 * @returns {TypeBuild}
 */
export function pipeline(validate, draw) {
  return (input) => {
    const model = validate(input);
    return model.ok ? ok(draw(model.value)) : model;
  };
}

/**
 * Returns a Build that accepts the listed diagram types. The type key of a document selects the entry.
 * A Map has no inherited keys, so a type such as "constructor" finds no entry.
 * A script that lists one type holds the code of that type only.
 * @param {Map<string, TypeBuild>} types
 * @returns {Build}
 */
export function createBuilder(types) {
  return (input) => {
    if (!isRecord(input)) {
      const message = "The document root must be a JSON object.";
      return fail("VALIDATION_ERROR", [
        problem("input/not-object", "$", message),
      ]);
    }
    const build =
      typeof input.type === "string" ? types.get(input.type) : undefined;
    if (build !== undefined) return build(input);
    const message = `The type must be one of: ${[...types.keys()].join(", ")}.`;
    return fail("VALIDATION_ERROR", [
      problem("input/bad-type", "$.type", message),
    ]);
  };
}
