import { drawErd } from "./erd/draw.mjs";
import { validateErd } from "./erd/validate.mjs";
import { isRecord } from "./fields.mjs";
import { drawFlow } from "./flow/draw.mjs";
import { validateFlow } from "./flow/validate.mjs";
import { fail, ok, problem } from "./result.mjs";
import { drawSequence } from "./sequence/draw.mjs";
import { validateSequence } from "./sequence/validate.mjs";
import { drawState } from "./state/draw.mjs";
import { validateState } from "./state/validate.mjs";

/** @import { Fields } from './fields.mjs' */
/** @import { Drawing } from './render/svg.mjs' */
/** @import { Result } from './result.mjs' */

/**
 * @template Model
 * @param {(input: Fields) => Result<Model>} validate
 * @param {(model: Model) => Drawing} draw
 * @returns {(input: Fields) => Result<Drawing>}
 */
function pipeline(validate, draw) {
  return (input) => {
    const model = validate(input);
    return model.ok ? ok(draw(model.value)) : model;
  };
}

// A Map has no inherited keys, so a type such as "constructor" finds no entry.
const TYPES = new Map([
  ["flow", pipeline(validateFlow, drawFlow)],
  ["sequence", pipeline(validateSequence, drawSequence)],
  ["state", pipeline(validateState, drawState)],
  ["erd", pipeline(validateErd, drawErd)],
]);

/**
 * Converts untrusted parsed JSON into a Drawing. The type key selects the diagram type.
 * @param {unknown} input
 * @returns {Result<Drawing>}
 */
export function buildDrawing(input) {
  if (!isRecord(input)) {
    const message = "The document root must be a JSON object.";
    return fail("VALIDATION_ERROR", [
      problem("input/not-object", "$", message),
    ]);
  }
  const build =
    typeof input.type === "string" ? TYPES.get(input.type) : undefined;
  if (build !== undefined) return build(input);
  const message = `The type must be one of: ${[...TYPES.keys()].join(", ")}.`;
  return fail("VALIDATION_ERROR", [
    problem("input/bad-type", "$.type", message),
  ]);
}
