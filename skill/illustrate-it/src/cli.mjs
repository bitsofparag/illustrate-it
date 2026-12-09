import path from "node:path";
import { readInput, writeOutput } from "./files.mjs";
import { validateFlow } from "./flow/validate.mjs";
import { layoutFlow } from "./layout/layout.mjs";
import { renderHtml } from "./render/html.mjs";
import { renderSvg } from "./render/svg.mjs";
import { fail, ok, problem } from "./result.mjs";

/** @import { Flow } from './flow/validate.mjs' */
/** @import { Layout } from './layout/layout.mjs' */
/** @import { Result } from './result.mjs' */

/** @typedef {Result<Record<string, unknown>>} CommandResult */

export const VERSION = "0.1.0";
const USAGE =
  "Usage: illustrate validate <input.json> | illustrate render <input.json> <output.html|output.svg>";

/**
 * @param {string} cwd
 * @param {string} inputPath
 * @returns {Promise<Result<{ flow: Flow, layout: Layout }>>}
 */
async function loadFlow(cwd, inputPath) {
  const text = await readInput(cwd, inputPath);
  if (!text.ok) return text;
  /** @type {unknown} */
  let parsed;
  try {
    parsed = JSON.parse(text.value);
  } catch (error) {
    const reason =
      error instanceof Error ? error.message : "unknown parser error";
    return fail("VALIDATION_ERROR", [
      problem("json/parse", "$", `The input file is not valid JSON: ${reason}`),
    ]);
  }
  const flow = validateFlow(parsed);
  if (!flow.ok) return flow;
  return ok({ flow: flow.value, layout: layoutFlow(flow.value) });
}

/**
 * @param {Flow} flow
 * @param {Layout} layout
 */
function summarize(flow, layout) {
  return {
    nodes: flow.nodes.length,
    edges: flow.edges.length,
    groups: flow.groups.length,
    width: layout.width,
    height: layout.height,
    warnings: layout.warnings,
  };
}

/**
 * @param {string} cwd
 * @param {string} inputPath
 * @param {string} outputPath
 * @returns {Promise<CommandResult>}
 */
async function render(cwd, inputPath, outputPath) {
  const loaded = await loadFlow(cwd, inputPath);
  if (!loaded.ok) return loaded;
  const { flow, layout } = loaded.value;
  const standalone = path.extname(outputPath) === ".svg";
  const svg = renderSvg(flow, layout, standalone);
  const written = await writeOutput(
    cwd,
    outputPath,
    standalone ? `${svg}\n` : renderHtml(flow, svg, VERSION),
  );
  if (!written.ok) return written;
  return ok({ output: written.value, ...summarize(flow, layout) });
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
    const loaded = await loadFlow(cwd, inputPath);
    return loaded.ok
      ? ok(summarize(loaded.value.flow, loaded.value.layout))
      : loaded;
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
    const reason = error instanceof Error ? error.message : "unknown error";
    result = fail("INTERNAL_ERROR", [problem("cli/unexpected", "$", reason)]);
  }
  if (result.ok)
    return { exitCode: 0, output: { success: true, data: result.value, meta } };
  const first = result.problems[0]?.message ?? "The command failed.";
  const error = { code: result.code, message: first, details: result.problems };
  return { exitCode: 1, output: { success: false, error, meta } };
}
