import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, readFile, symlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import {
  MAX_INPUT_BYTES,
  readInput,
  writeOutput,
} from "../skill/illustrate-it/src/files.mjs";
import { codesOf, withTempDir } from "./helpers.mjs";

/** Creates root/work as the working directory and root/secret.txt as a file outside it. */
async function withWorkdir(callback) {
  await withTempDir(async (root) => {
    const work = path.join(root, "work");
    await mkdir(work);
    await writeFile(path.join(root, "secret.txt"), "secret");
    await callback(work, root);
  });
}

test("readInput returns the text of a file inside the working directory", async () => {
  await withWorkdir(async (work) => {
    await writeFile(path.join(work, "in.json"), "{}");
    assert.deepEqual(await readInput(work, "in.json"), {
      ok: true,
      value: "{}",
    });
  });
});

test("readInput rejects a missing file, a directory, and a file above the size limit", async () => {
  await withWorkdir(async (work) => {
    await mkdir(path.join(work, "dir"));
    await writeFile(
      path.join(work, "big.json"),
      "x".repeat(MAX_INPUT_BYTES + 1),
    );
    assert.equal((await readInput(work, "none.json")).code, "NOT_FOUND");
    assert.deepEqual(codesOf(await readInput(work, "dir")), ["path/bad-input"]);
    assert.deepEqual(codesOf(await readInput(work, "big.json")), [
      "path/bad-input",
    ]);
  });
});

const PIPE_TEST = { skip: process.platform === "win32", timeout: 5000 };

test(
  "readInput rejects a named pipe and does not wait for a writer",
  PIPE_TEST,
  async () => {
    await withWorkdir(async (work) => {
      const made = spawnSync("mkfifo", [path.join(work, "pipe.json")]);
      assert.equal(made.status, 0, String(made.stderr));
      assert.deepEqual(codesOf(await readInput(work, "pipe.json")), [
        "path/bad-input",
      ]);
    });
  },
);

test("readInput rejects a path that leaves the working directory", async () => {
  await withWorkdir(async (work, root) => {
    await symlink(path.join(root, "secret.txt"), path.join(work, "link.json"));
    for (const input of [
      "../secret.txt",
      path.join(root, "secret.txt"),
      "link.json",
      ".",
    ]) {
      const result = await readInput(work, input);
      assert.equal(result.code, "FORBIDDEN", input);
      assert.deepEqual(codesOf(result), ["path/outside-workdir"]);
    }
  });
});

test("writeOutput creates missing directories and replaces an existing regular file", async () => {
  await withWorkdir(async (work) => {
    const first = await writeOutput(work, "out/deep/a.html", "one");
    assert.equal(first.ok, true);
    assert.equal(
      first.value.endsWith(path.join("work", "out", "deep", "a.html")),
      true,
    );
    await writeOutput(work, "out/deep/a.html", "two");
    assert.equal(await readFile(first.value, "utf8"), "two");
  });
});

test("writeOutput rejects a file name that does not end with .html or .svg", async () => {
  await withWorkdir(async (work) => {
    for (const output of ["a.js", "a.html.sh", "CLAUDE.md", "a"]) {
      assert.deepEqual(
        codesOf(await writeOutput(work, output, "x")),
        ["path/bad-format"],
        output,
      );
    }
  });
});

test("writeOutput rejects a target outside the working directory and creates no file there", async () => {
  await withWorkdir(async (work, root) => {
    await symlink(root, path.join(work, "up"));
    for (const output of [
      "../a.html",
      path.join(root, "a.html"),
      "up/a.html",
      "up/new/a.html",
    ]) {
      const result = await writeOutput(work, output, "x");
      assert.equal(result.code, "FORBIDDEN", output);
    }
    await assert.rejects(readFile(path.join(root, "a.html")), {
      code: "ENOENT",
    });
    await assert.rejects(readFile(path.join(root, "new", "a.html")), {
      code: "ENOENT",
    });
  });
});

test("writeOutput does not write through a symbolic link or over a directory", async () => {
  await withWorkdir(async (work, root) => {
    await symlink(path.join(root, "secret.txt"), path.join(work, "link.html"));
    await mkdir(path.join(work, "dir.html"));
    assert.deepEqual(codesOf(await writeOutput(work, "link.html", "x")), [
      "path/not-regular-file",
    ]);
    assert.deepEqual(codesOf(await writeOutput(work, "dir.html", "x")), [
      "path/not-regular-file",
    ]);
    assert.equal(
      await readFile(path.join(root, "secret.txt"), "utf8"),
      "secret",
    );
  });
});
