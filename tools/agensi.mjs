// Builds the Agensi package of the skill.
// Agensi stores no skill directory on the device of the buyer. The agent receives each script as text,
// writes the text to a temporary file, and runs that file. A script that imports another file of the
// package fails there, so this tool joins the modules of the renderer into scripts that import no file.
// The agent writes a whole script on each run. The package holds one script per diagram type,
// so the agent writes the code of one type only.
import { spawnSync } from "node:child_process";
import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SKILL_DIR = fileURLToPath(
  new URL("../skill/illustrate-it/", import.meta.url),
);
const ENTRIES_DIR = fileURLToPath(new URL("./entries/", import.meta.url));
const PACKAGE_NAME = "illustrate-it";
const COPIED = ["README.md", "LICENSE", "examples"];

/**
 * Returns each fragment of the SKILL.md of the repository with the text that replaces it.
 * @param {string[]} scripts - the script paths in the package, such as bin/flow.mjs.
 * @returns {[string, string][]}
 */
function replacementsFor(scripts) {
  const names = scripts.map((script) => `\`${script}\``).join(", ");
  const step = [
    `This skill holds one script per type: ${names}.`,
    "Write the script of the chosen type to a temporary file. Do not change its content.",
    "The name of the temporary file must end with `.mjs`, because Node.js reads a file with that ending as an ES module.",
    "Run the render command from the working directory.",
    "Replace `<script>` with the absolute path of the temporary file.",
    "Delete the temporary file after the command exits.",
  ].join(" ");
  return [
    [
      "Run the render command from the working directory. Replace `<skill-dir>` with the absolute path of this skill.",
      step,
    ],
    [
      'SKILL="$(cd "<skill-dir>" && pwd -P)"',
      'SCRIPT="$(cd "$(dirname "<script>")" && pwd -P)/$(basename "<script>")"',
    ],
    ['--allow-fs-read="$SKILL"', '--allow-fs-read="$SCRIPT"'],
    ['"$SKILL/bin/illustrate.mjs"', '"$SCRIPT"'],
  ];
}

/**
 * Returns the SKILL.md text for Agensi. The render command runs one temporary script
 * in place of a file in an installed skill directory.
 * @param {string} text - the SKILL.md of the repository.
 * @param {string[]} scripts - the script paths in the package, such as bin/flow.mjs.
 * @returns {string}
 */
export function toAgensiSkill(text, scripts) {
  const result = replacementsFor(scripts).reduce((current, [from, to]) => {
    if (!current.includes(from))
      throw new Error(`SKILL.md must hold this text: ${from}`);
    return current.replace(from, to);
  }, text);
  if (result.includes("<skill-dir>"))
    throw new Error("SKILL.md must hold <skill-dir> in the render step only.");
  return result;
}

/**
 * Joins one entry script and every module that it imports into one file.
 * Bun keeps the names and the line structure of the source, so a reviewer can read the result.
 * @param {string} entry
 * @param {string} outfile
 */
function bundle(entry, outfile) {
  const argv = ["build", entry, "--target=node", "--format=esm"];
  const result = spawnSync("bun", [...argv, `--outfile=${outfile}`], {
    encoding: "utf8",
  });
  if (result.error) throw result.error;
  if (result.status !== 0)
    throw new Error(`bun build failed: ${result.stderr}`);
}

/**
 * Writes the Agensi package to <outDir>/illustrate-it and returns that path.
 * The function deletes an earlier package at that path first.
 * @param {string} outDir
 * @returns {Promise<string>}
 */
export async function buildAgensiPackage(outDir) {
  const target = path.join(outDir, PACKAGE_NAME);
  await rm(target, { recursive: true, force: true });
  await mkdir(path.join(target, "bin"), { recursive: true });
  // tools/entries holds one entry script per diagram type.
  const names = (await readdir(ENTRIES_DIR)).sort();
  for (const name of names)
    bundle(path.join(ENTRIES_DIR, name), path.join(target, "bin", name));
  for (const name of COPIED)
    await cp(path.join(SKILL_DIR, name), path.join(target, name), {
      recursive: true,
    });
  const skill = await readFile(path.join(SKILL_DIR, "SKILL.md"), "utf8");
  await writeFile(
    path.join(target, "SKILL.md"),
    toAgensiSkill(
      skill,
      names.map((name) => `bin/${name}`),
    ),
  );
  return target;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const outDir = process.argv[2];
  if (outDir === undefined) throw new Error("Usage: agensi.mjs <out-dir>");
  process.stdout.write(`${await buildAgensiPackage(outDir)}\n`);
}
