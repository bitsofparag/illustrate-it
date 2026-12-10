# illustrate-it

illustrate-it is an agent skill that draws four diagram types: flow, sequence, state, and entity relationship. You ask your coding agent for a diagram. The agent writes one JSON document, and the renderer of the skill writes one static HTML or SVG file.

The skill imports no third-party module. The renderer opens no network connection, and the output file holds no script.

## Install

The skill requires Node.js 22.13 or later. Run one of these commands from your project directory:

```sh
npx skills add bitsofparag/illustrate-it
```

```sh
bunx skills add bitsofparag/illustrate-it
```

The `skills` tool requires Node.js 22.20 or later. It asks which agents receive the skill.

Then ask your agent for a diagram, for example "Draw the architecture of this service". The agent writes the diagram to `.illustrate-it/` in the working directory and replies with a link.

To change the code, clone this repository and run `bun install` once. Three `just` commands cover the work:

- `just example` renders the four example documents to `.illustrate-it/`.
- `just dev` renders one example again after each change to the skill package.
- `just check` runs the type check and every test.

## Documentation

- [Tutorial](docs/tutorial.md): render an example by hand, install the skill, and draw your first diagram.
- [Reference](docs/reference.md): diagram types, command line, development commands, and security rules.
- [Explanation](docs/explanation.md): the reasons for the JSON document, the output without script, and the `--permission` flag.

## License

The skill package and every other file of this repository are under the MIT license. See `LICENSE`. The package holds its own copy at `skill/illustrate-it/LICENSE`.
