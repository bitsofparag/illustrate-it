import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFile, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { run } from "../skill/illustrate-it/src/cli.mjs";
import { EXAMPLE, SKILL_DIR, withTempDir } from "./helpers.mjs";

async function withExample(callback) {
  await withTempDir(async (work) => {
    await copyFile(EXAMPLE, path.join(work, "in.flow.json"));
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
        "flow/bad-version",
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

test("the command in SKILL.md runs under the Node permission model", async () => {
  await withExample(async (work) => {
    const flags = [
      "--permission",
      `--allow-fs-read=${SKILL_DIR}`,
      `--allow-fs-read=${work}`,
      `--allow-fs-write=${work}`,
    ];
    const bin = path.join(SKILL_DIR, "bin", "illustrate.mjs");
    const child = spawnSync(
      process.execPath,
      [...flags, bin, "render", "in.flow.json", "out/diagram.html"],
      { cwd: work, encoding: "utf8" },
    );
    assert.equal(child.status, 0, child.stdout + child.stderr);
    assert.equal(JSON.parse(child.stdout).success, true);
    assert.equal(child.stderr, "");
  });
});
