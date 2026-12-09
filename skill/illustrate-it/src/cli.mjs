import path from "node:path";
import { readInput, writeOutput } from "./files.mjs";
import { renderHtml } from "./render/html.mjs";
import { renderSvg } from "./render/svg.mjs";
import { fail, ok, problem } from "./result.mjs";

/** @import { Build } from './builder.mjs' */
/** @import { Drawing } from './render/svg.mjs' */
/** @import { Result } from './result.mjs' */

/** @typedef {Result<Record<string, unknown>>} CommandResult */

export const VERSION = "1.0.0";
const USAGE =
  "Usage: illustrate validate <input.json> | illustrate render <input.json> <output.html|output.svg>";

/**
 * A Context holds the working directory and the Build of the diagram types that the command accepts.
 * @typedef {{ cwd: string, build: Build }} Context
 */

/**
 * @param {Context} context
 * @param {string} inputPath
 * @returns {Promise<Result<Drawing>>}
 */
async function loadDrawing({ cwd, build }, inputPath) {
  const text = await readInput(cwd, inputPath);
  if (!text.ok) return text;
  /** @type {unknown} */
  let parsed;
  try {
    parsed = JSON.parse(text.value);
  } catch (error) {
    const reason =
      error instanceof Error ? error.message : "unknown parser error";
    const message = `The input file is not valid JSON: ${reason}`;
    return fail("VALIDATION_ERROR", [problem("json/parse", "$", message)]);
  }
  return build(parsed);
}

/** @param {Drawing} drawing */
function summarize(drawing) {
  const { summary, width, height, warnings } = drawing;
  return { ...summary, width, height, warnings };
}

/**
 * @param {Context} context
 * @param {string} inputPath
 * @param {string} outputPath
 * @returns {Promise<CommandResult>}
 */
async function render(context, inputPath, outputPath) {
  const drawing = await loadDrawing(context, inputPath);
  if (!drawing.ok) return drawing;
  const standalone = path.extname(outputPath) === ".svg";
  const svg = renderSvg(drawing.value, standalone);
  const content = standalone
    ? `${svg}\n`
    : renderHtml(drawing.value, svg, VERSION);
  const written = await writeOutput(context.cwd, outputPath, content);
  if (!written.ok) return written;
  return ok({ output: written.value, ...summarize(drawing.value) });
}

/**
 * @param {string[]} argv
 * @param {Context} context
 * @returns {Promise<CommandResult>}
 */
async function dispatch(argv, context) {
  const [command, inputPath, outputPath, ...extra] = argv;
  if (
    command === "validate" &&
    inputPath !== undefined &&
    outputPath === undefined
  ) {
    const drawing = await loadDrawing(context, inputPath);
    return drawing.ok ? ok(summarize(drawing.value)) : drawing;
  }
  if (
    command === "render" &&
    inputPath !== undefined &&
    outputPath !== undefined &&
    extra.length === 0
  ) {
    return render(context, inputPath, outputPath);
  }
  return fail("VALIDATION_ERROR", [problem("cli/usage", "$", USAGE)]);
}

/**
 * Converts an exception into a failure. Node.js throws ERR_ACCESS_DENIED under the permission model.
 * @param {unknown} error
 * @returns {CommandResult}
 */
function describeException(error) {
  const known = error instanceof Error ? error : new Error("unknown error");
  if ("code" in known && known.code === "ERR_ACCESS_DENIED") {
    const shown =
      "resource" in known && typeof known.resource === "string"
        ? known.resource
        : "$";
    const message =
      "The Node.js permission flags of this command do not cover this path. " +
      "Keep the input and the output inside .illustrate-it in the working directory.";
    return fail("FORBIDDEN", [problem("cli/permission", shown, message)]);
  }
  return fail("INTERNAL_ERROR", [
    problem("cli/unexpected", "$", known.message),
  ]);
}

/**
 * Runs one command. The return value holds the exit code and the JSON document for stdout.
 * @param {string[]} argv
 * @param {string} cwd
 * @param {Build} build - converts the parsed input file into a Drawing.
 * @returns {Promise<{ exitCode: number, output: Record<string, unknown> }>}
 */
export async function run(argv, cwd, build) {
  const meta = { version: VERSION, timestamp: new Date().toISOString() };
  /** @type {CommandResult} */
  let result;
  try {
    result = await dispatch(argv, { cwd, build });
  } catch (error) {
    result = describeException(error);
  }
  if (result.ok)
    return { exitCode: 0, output: { success: true, data: result.value, meta } };
  const first = result.problems[0]?.message ?? "The command failed.";
  const error = { code: result.code, message: first, details: result.problems };
  return { exitCode: 1, output: { success: false, error, meta } };
}

/**
 * Runs the command of the process arguments in the working directory of the process.
 * Writes the JSON document to stdout and sets the exit code. Each entry script calls this function.
 * @param {Build} build
 */
export async function main(build) {
  const { exitCode, output } = await run(
    process.argv.slice(2),
    process.cwd(),
    build,
  );
  process.stdout.write(`${JSON.stringify(output, null, 2)}\n`);
  process.exitCode = exitCode;
}
