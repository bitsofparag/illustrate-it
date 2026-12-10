// These tests hold the contract of the Agensi package: one script per diagram type.
// Each script runs alone from a temporary file.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  symlink,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { buildAgensiPackage, toAgensiSkill } from "../tools/agensi.mjs";
import {
  EXAMPLES,
  SKILL_DIR,
  TYPES,
  examplePath,
  renderCommand,
} from "./helpers.mjs";
import {
  ALLOWED_BUILTINS,
  BANNED_APIS,
  MAX_LINE_LENGTH,
  importsOf,
  webAddressesIn,
} from "./rules.mjs";

const root = await mkdtemp(path.join(os.tmpdir(), "illustrate-it-agensi-"));
after(() => rm(root, { recursive: true, force: true }));
const packageDir = await buildAgensiPackage(path.join(root, "package"));
const scriptPath = (type) => path.join(packageDir, "bin", `${type}.mjs`);
const scripts = new Map(
  await Promise.all(
    TYPES.map(async (type) => [type, await readFile(scriptPath(type), "utf8")]),
  ),
);

/** Returns the name of the validator of one type, such as validateFlow. */
const SCRIPTS = TYPES.map((type) => `bin/${type}.mjs`).sort();
const validatorOf = (type) =>
  `validate${type[0].toUpperCase()}${type.slice(1)}`;

async function filesOf(directory) {
  const entries = await readdir(directory, {
    recursive: true,
    withFileTypes: true,
  });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) =>
      path.relative(directory, path.join(entry.parentPath, entry.name)),
    )
    .sort();
}

/** Makes a working directory that holds the example document of one type. Returns the directory. */
async function workDirWith(type) {
  const work = await mkdtemp(path.join(root, "work-"));
  await mkdir(path.join(work, ".illustrate-it"));
  await copyFile(
    examplePath(type),
    path.join(work, ".illustrate-it", EXAMPLES[type]),
  );
  return work;
}

/**
 * Runs the documented render command on the example of one type. script is the file that Node.js runs.
 * granted is the path of the second --allow-fs-read flag.
 */
function run({ script, granted, work, type, output }) {
  const flags = [
    "--permission",
    `--allow-fs-read=${work}`,
    `--allow-fs-read=${granted}`,
    `--allow-fs-write=${path.join(work, ".illustrate-it")}`,
  ];
  const input = path.join(".illustrate-it", EXAMPLES[type]);
  const target = path.join(".illustrate-it", output);
  return spawnSync(
    process.execPath,
    [...flags, script, "render", input, target],
    { cwd: work, encoding: "utf8" },
  );
}

/** Runs the render command and returns the text of the output file. */
function render(options) {
  const result = run(options);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const target = path.join(options.work, ".illustrate-it", options.output);
  return readFile(target, "utf8");
}

/** Copies the script of one type to a new temporary file outside the working directory. */
async function temporaryScript(type) {
  const script = path.join(
    await mkdtemp(path.join(root, "script-")),
    "run.mjs",
  );
  await copyFile(scriptPath(type), script);
  return script;
}

test("the Agensi package holds one script per type, the documents, and the examples", async () => {
  assert.deepEqual(await filesOf(packageDir), [
    "LICENSE",
    "README.md",
    "SKILL.md",
    ...SCRIPTS,
    ...Object.values(EXAMPLES)
      .map((name) => `examples/${name}`)
      .sort(),
  ]);
});

test("no file in the Agensi package holds a web address", async () => {
  for (const name of await filesOf(packageDir)) {
    const text = await readFile(path.join(packageDir, name), "utf8");
    assert.deepEqual(webAddressesIn(text), [], name);
  }
});

for (const type of TYPES) {
  const script = scripts.get(type);

  test(`the ${type} script imports only the allowed builtins and no other file`, () => {
    const specifiers = importsOf(script);
    assert.ok(specifiers.length > 0);
    for (const specifier of specifiers)
      assert.ok(ALLOWED_BUILTINS.includes(specifier), specifier);
  });

  test(`the ${type} script meets the source rules of the skill package`, () => {
    for (const pattern of BANNED_APIS) assert.doesNotMatch(script, pattern);
    assert.doesNotMatch(script, /[^\x09\x0a\x20-\x7e]/);
    assert.ok(
      script.split("\n").every((line) => line.length <= MAX_LINE_LENGTH),
    );
  });

  test(`the ${type} script holds the code of its own type only`, () => {
    assert.ok(script.includes(validatorOf(type)));
    for (const other of TYPES.filter((name) => name !== type))
      assert.ok(!script.includes(validatorOf(other)), validatorOf(other));
  });

  test(`the ${type} script renders its example to the same page as the skill package`, async () => {
    const work = await workDirWith(type);
    const script = await temporaryScript(type);
    const fromScript = await render({
      script,
      granted: script,
      work,
      type,
      output: "script.html",
    });
    const fromPackage = await render({
      script: path.join(SKILL_DIR, "bin", "illustrate.mjs"),
      granted: SKILL_DIR,
      work,
      type,
      output: "package.html",
    });
    assert.match(fromScript, /^<!doctype html>/);
    assert.equal(fromScript, fromPackage);
  });
}

test("the sequence script holds no graph layout code", () => {
  assert.ok(!scripts.get("sequence").includes("layoutGraph"));
  assert.ok(scripts.get("flow").includes("layoutGraph"));
});

test("a script rejects a document of another type and writes no file", async () => {
  const work = await workDirWith("sequence");
  const script = await temporaryScript("flow");
  const options = { script, granted: script, work, type: "sequence" };
  const result = run({ ...options, output: "wrong.html" });
  assert.equal(result.status, 1);
  const { error } = JSON.parse(result.stdout);
  assert.equal(error.details[0].code, "input/bad-type");
  assert.match(error.message, /one of: flow\.$/);
  assert.deepEqual(await readdir(path.join(work, ".illustrate-it")), [
    EXAMPLES.sequence,
  ]);
});

test("a script runs from a temporary file inside the working directory", async () => {
  const work = await workDirWith("flow");
  const script = path.join(work, "tmp-run.mjs");
  await copyFile(scriptPath("flow"), script);
  const html = await render({
    script,
    granted: script,
    work,
    type: "flow",
    output: "inside.html",
  });
  assert.match(html, /^<!doctype html>/);
});

// The temporary directory of macOS is a symbolic link. Node.js compares the permission flags with resolved paths.
test("the command in the Agensi SKILL.md runs when symbolic links lead to the script and to the working directory", async () => {
  const work = await workDirWith("state");
  const links = await mkdtemp(path.join(root, "links-"));
  const script = await temporaryScript("state");
  await symlink(path.dirname(script), path.join(links, "tmp"));
  await symlink(work, path.join(links, "work"));
  const skill = await readFile(path.join(packageDir, "SKILL.md"), "utf8");
  const command = renderCommand(skill, {
    "<script>": path.join(links, "tmp", "run.mjs"),
    "<slug>.<type>.json": EXAMPLES.state,
    "<slug>.html": "linked.html",
  });
  const shell = `cd "${path.join(links, "work")}" && ${command}`;
  const child = spawnSync("bash", ["-c", shell], { encoding: "utf8" });
  assert.equal(child.status, 0, child.stdout + child.stderr);
  assert.equal(JSON.parse(child.stdout).success, true);
});

test("toAgensiSkill replaces the skill directory with the path of the temporary script", async () => {
  const source = await readFile(path.join(SKILL_DIR, "SKILL.md"), "utf8");
  const skill = toAgensiSkill(source, SCRIPTS);
  assert.doesNotMatch(skill, /<skill-dir>/);
  assert.doesNotMatch(skill, /illustrate\.mjs/);
  for (const script of SCRIPTS) assert.ok(skill.includes(`\`${script}\``));
  assert.match(skill, /--allow-fs-read="\$SCRIPT"/);
  assert.match(skill, /"\$SCRIPT" render /);
  assert.match(skill, /must end with `\.mjs`/);
  assert.match(skill, /Delete the temporary file/);
  assert.equal(skill.split("\n---\n")[0], source.split("\n---\n")[0]);
  assert.equal(
    await readFile(path.join(packageDir, "SKILL.md"), "utf8"),
    skill,
  );
});

test("toAgensiSkill rejects a SKILL.md that lacks the documented command", () => {
  assert.throws(
    () => toAgensiSkill("# no command", SCRIPTS),
    /SKILL\.md must hold/,
  );
});

test("toAgensiSkill rejects a SKILL.md that names the skill directory outside the render step", async () => {
  const source = await readFile(path.join(SKILL_DIR, "SKILL.md"), "utf8");
  assert.throws(
    () => toAgensiSkill(`${source}\nSee <skill-dir>/examples.\n`, SCRIPTS),
    /render step only/,
  );
});
