import { createBuilder, pipeline } from "./builder.mjs";
import { drawErd } from "./erd/draw.mjs";
import { validateErd } from "./erd/validate.mjs";
import { drawFlow } from "./flow/draw.mjs";
import { validateFlow } from "./flow/validate.mjs";
import { drawSequence } from "./sequence/draw.mjs";
import { validateSequence } from "./sequence/validate.mjs";
import { drawState } from "./state/draw.mjs";
import { validateState } from "./state/validate.mjs";

/**
 * Converts untrusted parsed JSON into a Drawing. This Build accepts every diagram type.
 */
export const buildDrawing = createBuilder(
  new Map([
    ["flow", pipeline(validateFlow, drawFlow)],
    ["sequence", pipeline(validateSequence, drawSequence)],
    ["state", pipeline(validateState, drawState)],
    ["erd", pipeline(validateErd, drawErd)],
  ]),
);
