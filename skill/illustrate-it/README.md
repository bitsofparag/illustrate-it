# illustrate-it

Draws flow, sequence, state, and entity relationship diagrams from a small JSON document. Writes one static HTML or SVG file. Runs offline.

## What the skill does

1. The agent writes one JSON document that describes the diagram.
2. The renderer validates the document. For each invalid value, the renderer reports a code, a JSON path, and a message, so the agent can correct the document.
3. The renderer computes the layout. It assigns each node to a rank and routes each edge. It places each edge label at the position that covers the fewest nodes, labels, and edge lines.
4. The renderer writes one HTML page or one SVG file to `.illustrate-it/` in the working directory.

The HTML page has a light theme and a dark theme. The page follows the color scheme of the browser, and a switch on the page selects the other theme. The page holds no script.

## Diagram types

| Type       | Use for                                                                   |
| ---------- | ------------------------------------------------------------------------- |
| `flow`     | System architecture, workflow, pipeline.                                  |
| `sequence` | An API call chain or a request lifecycle, in time order.                  |
| `state`    | The states of one thing and the transitions between them.                 |
| `erd`      | Database tables, their fields and keys, and the relations between tables. |

`flow`, `state`, and `erd` diagrams run left to right or top to bottom. The agent also converts a Mermaid `flowchart`, `sequenceDiagram`, `stateDiagram`, or `erDiagram` that you paste.

## Example requests

- "Draw the architecture of this service."
- "Show the checkout request as a sequence diagram."
- "Draw the state machine of an order, top to bottom."
- "Draw the schema of these four tables as an SVG for the README."

## Requirements

Node.js 22.13 or later. The skill has no install step and no dependency.

## What the renderer cannot do

- The renderer opens no network connection. Its code imports only the file, path, and hash modules of Node.js.
- The renderer starts no process. The render command starts Node.js with `--permission`, so Node.js denies child processes, worker threads, and native addons.
- The renderer reads one input file and writes one output file. It rejects a path outside the working directory.
- The renderer changes no agent configuration and no file in the home directory.
- The renderer escapes every string of the document. The content security policy of the HTML page blocks every script and every network load.

## License

MIT. See `LICENSE`.
