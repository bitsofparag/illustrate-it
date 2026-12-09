import path from "node:path";
import { buildDrawing } from "./diagrams.mjs";
import { readInput, writeOutput } from "./files.mjs";
import { renderHtml } from "./render/html.mjs";
import { renderSvg } from "./render/svg.mjs";
import { fail, ok, problem } from "./result.mjs";

/** @import { Drawing } from './render/svg.mjs' */
/** @import { Result } from './result.mjs' */

/** @typedef {Result<Record<string, unknown>>} CommandResult */

export const VERSION = "0.2.0";
const USAGE =
  "Usage: illustrate validate <input.json> | illustrate render <input.json> <output.html|output.svg>";

/**
 * @param {string} cwd
 * @param {string} inputPath
 * @returns {Promise<Result<Drawing>>}
 */
async function loadDrawing(cwd, inputPath) {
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
  return buildDrawing(parsed);
}

/** @param {Drawing} drawing */
function summarize(drawing) {
  const { summary, width, height, warnings } = drawing;
  return { ...summary, width, height, warnings };
}

/**
 * @param {string} cwd
 * @param {string} inputPath
 * @param {string} outputPath
 * @returns {Promise<CommandResult>}
 */
async function render(cwd, inputPath, outputPath) {
  const drawing = await loadDrawing(cwd, inputPath);
  if (!drawing.ok) return drawing;
  const standalone = path.extname(outputPath) === ".svg";
  const svg = renderSvg(drawing.value, standalone);
  const content = standalone
    ? `${svg}\n`
    : renderHtml(drawing.value, svg, VERSION);
  const written = await writeOutput(cwd, outputPath, content);
  if (!written.ok) return written;
  return ok({ output: written.value, ...summarize(drawing.value) });
}

/**
 * @param {string[]} argv
 * @param {string} cwd
 * @returns {Promise<CommandResult>}
 */
async function dispatch(argv, cwd) {
  const [command, inputPath, outputPath, ...extra] = argv;
  if (
    command === "validate" &&
    inputPath !== undefined &&
    outputPath === undefined
  ) {
    const drawing = await loadDrawing(cwd, inputPath);
    return drawing.ok ? ok(summarize(drawing.value)) : drawing;
  }
  if (
    command === "render" &&
    inputPath !== undefined &&
    outputPath !== undefined &&
    extra.length === 0
  ) {
    return render(cwd, inputPath, outputPath);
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
 * @returns {Promise<{ exitCode: number, output: Record<string, unknown> }>}
 */
export async function run(argv, cwd) {
  const meta = { version: VERSION, timestamp: new Date().toISOString() };
  /** @type {CommandResult} */
  let result;
  try {
    result = await dispatch(argv, cwd);
  } catch (error) {
    result = describeException(error);
  }
  if (result.ok)
    return { exitCode: 0, output: { success: true, data: result.value, meta } };
  const first = result.problems[0]?.message ?? "The command failed.";
  const error = { code: result.code, message: first, details: result.problems };
  return { exitCode: 1, output: { success: false, error, meta } };
}
