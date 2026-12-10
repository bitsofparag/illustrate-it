import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  copyFile,
  cp,
  mkdir,
  readFile,
  realpath,
  symlink,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { run as runWith } from "../skill/illustrate-it/src/cli.mjs";
import { buildDrawing } from "../skill/illustrate-it/src/diagrams.mjs";
import {
  EXAMPLES,
  SKILL_DIR,
  TYPES,
  examplePath,
  renderCommand,
  withTempDir,
} from "./helpers.mjs";

/** Runs one command with every diagram type, as bin/illustrate.mjs does. */
const run = (argv, cwd) => runWith(argv, cwd, buildDrawing);

async function withExample(callback) {
  await withTempDir(async (work) => {
    await copyFile(examplePath("flow"), path.join(work, "in.flow.json"));
    await callback(work);
  });
}

test("render writes an HTML file and reports the summary", async () => {
  await withExample(async (work) => {
    const { exitCode, output } = await run(
      ["render", "in.flow.json", "out.html"],
      work,
    );
    assert.equal(exitCode, 0);
    assert.equal(output.success, true);
    assert.equal(output.data.nodes, 8);
    assert.deepEqual(output.data.warnings, []);
    assert.match(output.meta.timestamp, /^\d{4}-\d{2}-\d{2}T/);
    assert.ok(
      (await readFile(output.data.output, "utf8")).startsWith(
        "<!doctype html>",
      ),
    );
  });
});

test("render writes a standalone SVG file when the output name ends with .svg", async () => {
  await withExample(async (work) => {
    const { output } = await run(["render", "in.flow.json", "out.svg"], work);
    assert.ok(
      (await readFile(output.data.output, "utf8")).startsWith(
        '<svg class="diagram" xmlns=',
      ),
    );
  });
});

test("render writes an HTML page for the example of each diagram type", async () => {
  await withTempDir(async (work) => {
    for (const type of TYPES) {
      await copyFile(examplePath(type), path.join(work, EXAMPLES[type]));
      const argv = ["render", EXAMPLES[type], `out/${type}.html`];
      const { exitCode, output } = await run(argv, work);
      assert.equal(exitCode, 0, JSON.stringify(output.error));
      assert.deepEqual(output.data.warnings, []);
      const html = await readFile(output.data.output, "utf8");
      assert.ok(html.startsWith("<!doctype html>"), type);
    }
  });
});

test("validate reports the summary and writes no file", async () => {
  await withExample(async (work) => {
    const { exitCode, output } = await run(["validate", "in.flow.json"], work);
    assert.equal(exitCode, 0);
    assert.equal(output.data.edges, 8);
    assert.equal("output" in output.data, false);
  });
});

test("a failed command returns exit code 1 and the error envelope", async () => {
  await withTempDir(async (work) => {
    await writeFile(path.join(work, "broken.json"), "{");
    await writeFile(path.join(work, "wrong.json"), '{"type":"flow"}');
    const cases = [
      [["render", "broken.json", "out.html"], "VALIDATION_ERROR", "json/parse"],
      [
        ["render", "wrong.json", "out.html"],
        "VALIDATION_ERROR",
        "input/bad-version",
      ],
      [["render", "none.json", "out.html"], "NOT_FOUND", "path/not-found"],
      [["validate", "../x.json"], "NOT_FOUND", "path/not-found"],
      [["render", "wrong.json"], "VALIDATION_ERROR", "cli/usage"],
      [["open", "x"], "VALIDATION_ERROR", "cli/usage"],
      [[], "VALIDATION_ERROR", "cli/usage"],
    ];
    for (const [argv, code, detail] of cases) {
      const { exitCode, output } = await run(argv, work);
      assert.equal(exitCode, 1, argv.join(" "));
      assert.equal(output.success, false);
      assert.equal(output.error.code, code, argv.join(" "));
      assert.ok(
        output.error.details.some((entry) => entry.code === detail),
        argv.join(" "),
      );
    }
  });
});

test("an unexpected exception becomes an INTERNAL_ERROR envelope", async () => {
  const { exitCode, output } = await run(
    ["validate", "in.json"],
    "/nonexistent-working-directory",
  );
  assert.equal(exitCode, 1);
  assert.equal(output.error.code, "INTERNAL_ERROR");
});

/** Runs the render command of SKILL.md. readGrants holds the read paths in flag order. */
function renderUnderPermission(skillDir, work, readGrants, output) {
  const flags = [
    "--permission",
    ...readGrants.map((granted) => `--allow-fs-read=${granted}`),
    `--allow-fs-write=${path.join(work, ".illustrate-it")}`,
  ];
  const bin = path.join(skillDir, "bin", "illustrate.mjs");
  const argv = ["render", ".illustrate-it/in.state.json", output];
  return spawnSync(process.execPath, [...flags, bin, ...argv], {
    cwd: work,
    encoding: "utf8",
  });
}

/** Creates a working directory with one input document and a copy of the skill. */
async function installSkill(root, workName, skillName) {
  const base = await realpath(root);
  const [work, skillDir] = [
    path.join(base, workName),
    path.join(base, skillName),
  ];
  await mkdir(path.join(work, ".illustrate-it"), { recursive: true });
  await cp(SKILL_DIR, skillDir, { recursive: true });
  const input = path.join(work, ".illustrate-it", "in.state.json");
  await copyFile(examplePath("state"), input);
  return { work, skillDir };
}

// Node.js denies a granted directory when another grant extends its path (nodejs/node issue 66812).
// Each layout places the skill directory at a different position relative to the working directory.
const INSTALL_LAYOUTS = {
  "outside the working directory": ["project", "elsewhere/skill"],
  "inside the working directory": ["project", "project/.agents/skills/it"],
  "beside the working directory with a longer name": ["app", "app-skill"],
  "beside the working directory with a shorter name": ["app-work", "app"],
};

for (const [name, [workName, skillName]] of Object.entries(INSTALL_LAYOUTS)) {
  test(`the command in SKILL.md runs under the Node permission model with the skill ${name}`, async () => {
    await withTempDir(async (root) => {
      const { work, skillDir } = await installSkill(root, workName, skillName);
      const orders = [
        [work, skillDir],
        [skillDir, work],
      ];
      for (const readGrants of orders) {
        const output = ".illustrate-it/out.html";
        const child = renderUnderPermission(skillDir, work, readGrants, output);
        assert.equal(child.status, 0, child.stdout + child.stderr);
        assert.equal(JSON.parse(child.stdout).success, true);
        assert.equal(child.stderr, "");
      }
    });
  });
}

// Node.js compares the permission flags with resolved paths. A skill directory is often a symbolic link.
test("the command in SKILL.md runs when symbolic links lead to the working directory and to the skill", async () => {
  await withTempDir(async (root) => {
    const { work, skillDir } = await installSkill(
      root,
      "project",
      "real/skill",
    );
    const base = await realpath(root);
    const links = { work: path.join(base, "w"), skill: path.join(base, "s") };
    await symlink(work, links.work);
    await symlink(skillDir, links.skill);
    const skill = await readFile(path.join(SKILL_DIR, "SKILL.md"), "utf8");
    const command = renderCommand(skill, {
      "<skill-dir>": links.skill,
      "<slug>.<type>.json": "in.state.json",
      "<slug>.html": "out.html",
    });
    const child = spawnSync(
      "bash",
      ["-c", `cd "${links.work}" && ${command}`],
      {
        encoding: "utf8",
      },
    );
    assert.equal(child.status, 0, child.stdout + child.stderr);
    const { data } = JSON.parse(child.stdout);
    assert.equal(data.output, path.join(work, ".illustrate-it", "out.html"));
  });
});

test("the permission model denies a write outside the granted directory", async () => {
  await withTempDir(async (root) => {
    const { work, skillDir } = await installSkill(root, "project", "skill");
    const grants = [work, skillDir];
    const child = renderUnderPermission(skillDir, work, grants, "escape.html");
    const output = JSON.parse(child.stdout);
    assert.equal(child.status, 1);
    assert.equal(output.error.code, "FORBIDDEN");
    assert.equal(output.error.details[0].code, "cli/permission");
    assert.ok(output.error.details[0].path.startsWith(work));
    await assert.rejects(readFile(path.join(work, "escape.html")), {
      code: "ENOENT",
    });
  });
});
