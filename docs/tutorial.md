# Tutorial: draw your first diagram

You render one example by hand, install the skill, and ask the agent for a diagram. Steps 1 and 2 need a clone of this repository. Run their commands from the root of the clone.

## 1. Check the Node.js version

```sh
node --version
```

The command must print `v22.13.0` or a later version. Earlier versions of Node.js 22 reject the `--permission` flag of the render command.

## 2. Render an example

The first command creates the output directory. The second command reads one example document and writes one HTML page.

```sh
mkdir -p .illustrate-it
node skill/illustrate-it/bin/illustrate.mjs render skill/illustrate-it/examples/web-app.flow.json .illustrate-it/web-app.html
```

The renderer prints a JSON result. This result is shortened:

```json
{
  "success": true,
  "data": {
    "output": "/path/to/illustrate-it/.illustrate-it/web-app.html",
    "nodes": 8,
    "edges": 8,
    "groups": 3,
    "warnings": []
  }
}
```

`"success": true` means that the file at `data.output` exists. Open `.illustrate-it/web-app.html` in a browser. The page uses the light or the dark color scheme of the browser. The control "Switch theme" selects the other theme.

## 3. Install the skill

An agent skill is usually installed with the `skills` command line tool. `npx` or `bunx` downloads the tool and runs it, so the tool itself needs no install. The tool requires Node.js 22.20 or later.

Run one of these commands from your project directory:

```sh
npx skills add bitsofparag/illustrate-it
```

```sh
bunx skills add bitsofparag/illustrate-it
```

The tool asks which agents receive the skill, then installs the skill for the current project. Add `-g` to install the skill for every project of your user account.

The skill needs no build step and no package after the install.

## 4. Ask the agent for a diagram

Start the agent in a project directory and send this request:

```text
Draw the architecture of this service.
```

The agent writes two files to `.illustrate-it/` in the working directory: the JSON document and the HTML page. The agent replies with a link to the page.

## Next steps

- [Reference](reference.md) holds the diagram types, the command line, and the security rules.
- [Explanation](explanation.md) gives the reasons for the design.
