# Explanation

This page gives the reasons for the design of illustrate-it. [Reference](reference.md) holds the facts.

## Why the agent writes a document and the renderer draws it

An agent that writes SVG must compute each coordinate, so two requests for the same diagram give two different layouts. In illustrate-it, the agent states only the structure: the nodes, the edges, and the groups. The renderer computes every position, so the same document always gives the same picture.

The validator runs before the layout. For each invalid value, it reports a code, a JSON path, and a message. The agent corrects that value and runs the command again.

## Why the output file cannot run code

A diagram holds text from your request and from your source code, and that text can hold markup. The renderer escapes every string of the document. The HTML page holds no script, and its content security policy blocks every script and every network load. The theme control is a checkbox that CSS reads.

## Why the render command uses `--permission`

With `--permission`, Node.js denies child processes, worker threads, native addons, and each file path that no flag grants. The command grants read access to the working directory and to the skill directory, and write access to `.illustrate-it/`. A defect in the renderer then cannot read or write a file outside these directories.

The permission model has three limits that the code and the command cover:

- **Network.** The permission model of Node.js 24 does not restrict network access. On that version, only the rule "No network access" of the [security rules](reference.md#security-rules) prevents a network connection.
- **Symbolic links.** Node.js compares each permission flag with the resolved path of a file. A flag that names a symbolic link grants no access to the target of the link. The command in `SKILL.md` passes each path through `pwd -P`, which resolves every symbolic link.
- **Nested directories.** Node.js issue [66812](https://github.com/nodejs/node/issues/66812) describes a defect in Node.js 20, 24, and 26. Node.js denies access to a granted directory when the path of another granted directory begins with the path of that directory. This happens when the skill directory is inside the working directory. It also happens when the skill directory is beside the working directory and its name begins with the name of the working directory. In both layouts, `realpath` fails on the working directory with the error code `ERR_ACCESS_DENIED`. `files.mjs` then uses the working directory path without resolving its symbolic links. Each later containment check still compares resolved paths, so this fallback permits no path outside the working directory.

`test/cli.test.mjs` runs the command text of `SKILL.md` in four install layouts, in both orders of the two `--allow-fs-read` flags, and through symbolic links.

## What the skill does not do

- The output is static. The page has no zoom, no search, and no animation.
- The renderer writes HTML and SVG only. It writes no PNG, JPEG, or PDF file.
- The renderer draws the four [diagram types](reference.md#diagram-types). It draws no icons and no cloud provider logos.
- The renderer places every node. A document cannot set a coordinate.
