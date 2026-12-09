import { constants } from "node:fs";
import { lstat, mkdir, open, realpath } from "node:fs/promises";
import path from "node:path";
import { fail, ok, problem } from "./result.mjs";

/** @import { Failure, Result } from './result.mjs' */

export const MAX_INPUT_BYTES = 1024 * 1024;
const FORMATS = [".html", ".svg"];

/**
 * @param {string} root
 * @param {string} target
 */
function isInside(root, target) {
  const relative = path.relative(root, target);
  if (relative === "" || path.isAbsolute(relative)) return false;
  return relative !== ".." && !relative.startsWith(`..${path.sep}`);
}

/**
 * @param {string} shown
 * @returns {Failure}
 */
function outsideWorkdir(shown) {
  const message =
    "The path must resolve to a location inside the working directory.";
  return fail("FORBIDDEN", [problem("path/outside-workdir", shown, message)]);
}

/** @param {unknown} error */
function isMissing(error) {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}

/**
 * @template T
 * @param {Promise<T>} pending
 * @returns {Promise<T | null>}
 */
async function nullWhenMissing(pending) {
  try {
    return await pending;
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}

/**
 * Returns the real path of the working directory.
 * Node.js issue 66812: the permission model denies a granted directory when another grant extends its path.
 * In that case this function returns the given path. A given path that is not a real path makes each
 * later containment check fail, so the fallback grants no access.
 * @param {string} cwd
 * @returns {Promise<string>}
 */
async function resolveRoot(cwd) {
  try {
    return await realpath(cwd);
  } catch (error) {
    const denied = error instanceof Error && "code" in error;
    if (denied && error.code === "ERR_ACCESS_DENIED") return path.resolve(cwd);
    throw error;
  }
}

/**
 * @param {string} directory
 * @returns {Promise<string>}
 */
async function nearestExisting(directory) {
  for (let current = directory; ; current = path.dirname(current)) {
    const real = await nullWhenMissing(realpath(current));
    if (real !== null) return real;
  }
}

/**
 * @param {string} cwd
 * @param {string} inputPath
 * @returns {Promise<Result<string>>}
 */
export async function readInput(cwd, inputPath) {
  const root = await resolveRoot(cwd);
  const real = await nullWhenMissing(realpath(path.resolve(root, inputPath)));
  if (real === null)
    return fail("NOT_FOUND", [
      problem("path/not-found", inputPath, "The input file does not exist."),
    ]);
  if (!isInside(root, real)) return outsideWorkdir(inputPath);
  const handle = await open(real, constants.O_RDONLY);
  try {
    const info = await handle.stat();
    if (info.isFile() && info.size <= MAX_INPUT_BYTES)
      return ok(await handle.readFile("utf8"));
    const message = `The input must be a regular file of at most ${MAX_INPUT_BYTES} bytes.`;
    return fail("VALIDATION_ERROR", [
      problem("path/bad-input", inputPath, message),
    ]);
  } finally {
    await handle.close();
  }
}

/**
 * Writes one file. The resolved target, with every symbolic link followed, must stay inside cwd.
 * @param {string} cwd
 * @param {string} outputPath
 * @param {string} content
 * @returns {Promise<Result<string>>}
 */
export async function writeOutput(cwd, outputPath, content) {
  const root = await resolveRoot(cwd);
  const target = path.resolve(root, outputPath);
  if (!FORMATS.includes(path.extname(target))) {
    const message = "The output file name must end with .html or .svg.";
    return fail("VALIDATION_ERROR", [
      problem("path/bad-format", outputPath, message),
    ]);
  }
  const parent = path.dirname(target);
  const anchor = await nearestExisting(parent);
  if (!isInside(root, target) || (anchor !== root && !isInside(root, anchor)))
    return outsideWorkdir(outputPath);
  await mkdir(parent, { recursive: true });
  const final = path.join(await realpath(parent), path.basename(target));
  if (!isInside(root, final)) return outsideWorkdir(outputPath);
  const existing = await nullWhenMissing(lstat(final));
  if (existing !== null && !existing.isFile()) {
    const message = "The output path exists and is not a regular file.";
    return fail("FORBIDDEN", [
      problem("path/not-regular-file", outputPath, message),
    ]);
  }
  const flags =
    constants.O_WRONLY |
    constants.O_CREAT |
    constants.O_TRUNC |
    (constants.O_NOFOLLOW ?? 0);
  const handle = await open(final, flags, 0o644);
  try {
    await handle.writeFile(content, "utf8");
  } finally {
    await handle.close();
  }
  return ok(final);
}
