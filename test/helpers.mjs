import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const SKILL_DIR = fileURLToPath(
  new URL("../skill/illustrate-it/", import.meta.url),
);
export const EXAMPLE = path.join(SKILL_DIR, "examples", "web-app.flow.json");

export async function loadExample() {
  return JSON.parse(await readFile(EXAMPLE, "utf8"));
}

/** Runs the callback with a new empty directory and removes the directory afterward. */
export async function withTempDir(callback) {
  const directory = await mkdtemp(path.join(os.tmpdir(), "illustrate-it-"));
  try {
    return await callback(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

export function codesOf(result) {
  return result.ok ? [] : result.problems.map((entry) => entry.code);
}

export function flowWith(changes) {
  const base = {
    type: "flow",
    version: 1,
    title: "Two services",
    nodes: [
      { id: "a", label: "A" },
      { id: "b", label: "B" },
    ],
    edges: [{ from: "a", to: "b" }],
  };
  return { ...base, ...changes };
}
