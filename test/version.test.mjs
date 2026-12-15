import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { VERSION } from "../skill/illustrate-it/src/cli.mjs";
import { SKILL_DIR } from "./helpers.mjs";

test("package.json, SKILL.md, and the renderer hold the same version", async () => {
  const manifestPath = path.join(SKILL_DIR, "../..", "package.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  const skill = await readFile(path.join(SKILL_DIR, "SKILL.md"), "utf8");
  const stated = skill.match(/^  version: "(.+)"$/m)?.[1];
  assert.equal(VERSION, manifest.version);
  assert.equal(stated, manifest.version);
});
