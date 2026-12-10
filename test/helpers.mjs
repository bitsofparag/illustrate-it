import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const SKILL_DIR = fileURLToPath(
  new URL("../skill/illustrate-it/", import.meta.url),
);
export const EXAMPLES = {
  flow: "web-app.flow.json",
  sequence: "checkout.sequence.json",
  state: "order.state.json",
  erd: "shop.erd.json",
};
export const TYPES = Object.keys(EXAMPLES);

export function examplePath(type) {
  return path.join(SKILL_DIR, "examples", EXAMPLES[type]);
}

export async function loadExample(type = "flow") {
  return JSON.parse(await readFile(examplePath(type), "utf8"));
}

/** Returns the smallest valid document of one type. */
export function minimal(type) {
  const head = { type, version: 1, title: "T" };
  const documents = {
    flow: { ...head, nodes: [{ id: "a", label: "A" }] },
    sequence: {
      ...head,
      participants: [{ id: "a", label: "A" }],
      messages: [{ from: "a", to: "a", label: "m" }],
    },
    state: {
      ...head,
      start: "a",
      states: [{ id: "a", label: "A", kind: "final" }],
    },
    erd: { ...head, entities: [{ id: "a" }] },
  };
  return documents[type];
}

/**
 * Returns the render command of a SKILL.md text as one shell script.
 * replacements maps each placeholder of the command to its value. The script runs this Node.js binary.
 */
export function renderCommand(skillText, replacements) {
  const block = skillText.match(/```bash\n([\s\S]*?)\n\s*```/);
  if (block === null) throw new Error("SKILL.md holds no bash block.");
  const command = Object.entries(replacements).reduce(
    (text, [from, to]) => text.replaceAll(from, to),
    block[1],
  );
  return command.replace(/^(\s*)node /m, `$1"${process.execPath}" `);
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

/** Registers one test per case. Each case is [name, input, expected problem code]. */
export function testRejections(test, assert, label, validate, cases) {
  for (const [name, input, code] of cases) {
    test(`${label} rejects ${name}`, () => {
      const result = validate(input);
      assert.equal(result.ok, false);
      assert.equal(result.code, "VALIDATION_ERROR");
      const codes = codesOf(result);
      assert.ok(codes.includes(code), `expected ${code}, got ${codes}`);
    });
  }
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

/** Returns each number that follows the prefix in the markup, such as the x of each lifeline. */
export function numbersAfter(markup, prefix) {
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`${escaped}(-?[0-9.]+)`, "g");
  return [...markup.matchAll(pattern)].map((match) => Number(match[1]));
}
