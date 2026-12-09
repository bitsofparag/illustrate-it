// These tests hold the security contract of the skill package. Each test maps to one audit category.
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { SKILL_DIR } from "./helpers.mjs";

const ALLOWED_BUILTINS = [
  "node:crypto",
  "node:fs",
  "node:fs/promises",
  "node:path",
];
const ALLOWED_EXTENSIONS = [".mjs", ".md", ".json"];
const MAX_FILE_LINES = 300;
const MAX_LINE_LENGTH = 400;

const entries = await readdir(SKILL_DIR, {
  recursive: true,
  withFileTypes: true,
});
const files = await Promise.all(
  entries
    .filter((entry) => entry.isFile())
    .map(async (entry) => {
      const absolute = path.join(entry.parentPath, entry.name);
      return {
        absolute,
        relative: path.relative(SKILL_DIR, absolute),
        text: await readFile(absolute, "utf8"),
      };
    }),
);
const sources = files.filter((file) => file.relative.endsWith(".mjs"));

function importsOf(text) {
  const pattern = /(?:\bfrom\s+|\bimport\s+|\bimport\s*\(\s*)['"]([^'"]+)['"]/g;
  return [...text.matchAll(pattern)].map((match) => match[1]);
}

test("the package holds source files to check", () => {
  assert.ok(sources.length >= 25);
  assert.ok(files.some((file) => file.relative === "SKILL.md"));
});

test("EXTERNAL_DOWNLOADS and COMMAND_EXECUTION: each import is a relative file or an allowed builtin", () => {
  for (const file of sources) {
    for (const specifier of importsOf(file.text)) {
      if (ALLOWED_BUILTINS.includes(specifier)) continue;
      assert.ok(
        specifier.startsWith("."),
        `${file.relative} imports ${specifier}`,
      );
      const target = path.resolve(path.dirname(file.absolute), specifier);
      assert.ok(
        target.startsWith(SKILL_DIR),
        `${file.relative} imports a file outside the package`,
      );
    }
  }
});

test("EXTERNAL_DOWNLOADS and COMMAND_EXECUTION: no source calls a network, process, or code-loading API", () => {
  const banned = [
    /\bfetch\s*\(/,
    /\bXMLHttpRequest\b/,
    /\bWebSocket\b/,
    /\bEventSource\b/,
    /\beval\s*\(/,
    /\bnew\s+Function\b/,
    /\bimport\s*\(/,
    /\brequire\s*\(/,
    /\bprocess\.(env|binding|dlopen|kill|chdir)\b/,
    /\bchild_process\b/,
    /\bhomedir\b/,
  ];
  for (const file of sources) {
    for (const pattern of banned)
      assert.doesNotMatch(file.text, pattern, file.relative);
  }
});

test("PERSISTENCE: no file names an agent configuration file or a home directory path", () => {
  const banned = [
    /CLAUDE\.md/i,
    /AGENTS\.md/i,
    /GEMINI\.md/i,
    /\.cursorrules/i,
    /settings\.json/i,
    /~\//,
    /\$HOME\b/,
    /\bcrontab\b/,
    /\.bashrc|\.zshrc|\.profile/,
  ];
  for (const file of files) {
    for (const pattern of banned)
      assert.doesNotMatch(file.text, pattern, file.relative);
  }
});

test("OBFUSCATION: each file is short, readable text of an allowed type", () => {
  for (const file of files) {
    assert.ok(
      file.relative === "LICENSE" ||
        ALLOWED_EXTENSIONS.includes(path.extname(file.relative)),
      file.relative,
    );
    assert.doesNotMatch(file.relative, /(^|\/)(vendor|node_modules|dist)\//);
    const lines = file.text.split("\n");
    assert.ok(
      lines.length <= MAX_FILE_LINES,
      `${file.relative} has ${lines.length} lines`,
    );
    assert.ok(
      lines.every((line) => line.length <= MAX_LINE_LENGTH),
      `${file.relative} has a line above ${MAX_LINE_LENGTH} characters`,
    );
    assert.doesNotMatch(
      file.text,
      /[^\x09\x0a\x20-\x7e]/,
      `${file.relative} holds a non-ASCII or control character`,
    );
    assert.doesNotMatch(
      file.text,
      /\batob\s*\(|\bfromCharCode\b|\\x[0-9a-f]{2}\\x[0-9a-f]{2}/i,
      file.relative,
    );
  }
});
