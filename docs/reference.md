# Reference

This page holds the facts of illustrate-it: the diagram types, the command line, the development commands, and the security rules. [Explanation](explanation.md) gives the reasons.

## Diagram types

| Type       | Use for                                                                   | Example document                                      |
| ---------- | ------------------------------------------------------------------------- | ----------------------------------------------------- |
| `flow`     | System architecture, workflow, pipeline.                                  | `skill/illustrate-it/examples/web-app.flow.json`      |
| `sequence` | An API call chain or a request lifecycle, in time order.                  | `skill/illustrate-it/examples/checkout.sequence.json` |
| `state`    | The states of one thing and the transitions between them.                 | `skill/illustrate-it/examples/order.state.json`       |
| `erd`      | Database tables, their fields and keys, and the relations between tables. | `skill/illustrate-it/examples/shop.erd.json`          |

## Document format

[`skill/illustrate-it/SKILL.md`](../skill/illustrate-it/SKILL.md) is the reference of the JSON format. It holds one table of keys, limits, and default values for each diagram type. The agent reads the same file, so the agent and you use one description.

## Command line

| Command                                                | Result                                                                                     |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| `node bin/illustrate.mjs render <input.json> <output>` | Validates the document and writes the output file. `<output>` ends with `.html` or `.svg`. |
| `node bin/illustrate.mjs validate <input.json>`        | Validates the document. Writes no file.                                                    |

Each command prints one JSON result on stdout.

| Key             | Content                                                                               |
| --------------- | ------------------------------------------------------------------------------------- |
| `success`       | `true` with exit code 0. `false` with exit code 1.                                    |
| `data.output`   | The absolute path of the output file. Only `render` sets this key.                    |
| `data.warnings` | Problems that do not stop the render, for example a state that no transition reaches. |
| `error.code`    | `VALIDATION_ERROR`, `FORBIDDEN`, or `INTERNAL_ERROR`.                                 |
| `error.details` | One entry for each problem: a `code`, a JSON `path`, and a `message`.                 |

Both paths of a command must resolve inside the working directory.

## Development commands

| Command        | Result                                                                                                                              |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `just check`   | Runs the TypeScript type check and every test. The run fails when line, branch, or function coverage is below 80%.                  |
| `just example` | Renders the four example documents to `.illustrate-it/`: `web-app.html`, `web-app.svg`, `checkout.html`, `order.html`, `shop.html`. |
| `just dev`     | Renders `web-app.html` again after each change to a file in the skill package.                                                      |

`just check` requires Bun. Run `bun install` once. It installs the TypeScript compiler that the type check uses.

`just version <number>` writes one version number to `package.json`, `SKILL.md`, and `cli.mjs`. It then runs the test that compares the three fields. Example: `just version 1.0.3`.

## Security rules

The tests in `test/policy.test.mjs`, `test/files.test.mjs`, and `test/render.test.mjs` assert each rule in this table. When a change breaks a rule, a test fails, so `just check` fails.

| Rule                 | Mechanism                                                                                                                                                                              |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No network access    | Source files import only `node:fs`, `node:fs/promises`, `node:path`, `node:crypto`, and relative files. No source file calls `fetch` or another network API.                           |
| No process execution | No source file imports a process API. The command in `SKILL.md` starts Node.js with `--permission`. With that flag, Node.js denies child processes, worker threads, and native addons. |
| No persistence       | No file in the package names an agent configuration file or a home directory path.                                                                                                     |
| No hidden code       | Each file is ASCII text of at most 300 lines. No line exceeds 400 characters. The package has no `vendor`, `node_modules`, or `dist` directory.                                        |
| Confined file access | The renderer reads one input file and writes one `.html` or `.svg` file. The renderer follows symbolic links in both paths, then rejects a path outside the working directory.         |
| Inert output         | The renderer escapes every string of the input document. The HTML page holds no script. The content security policy of the page blocks every script and every network load.            |
| No web address       | No file in the package holds a web address. The one exception is the SVG namespace string that the renderer writes into a standalone SVG file.                                         |
