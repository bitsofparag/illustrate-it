skill := "skill/illustrate-it"
example := skill / "examples/web-app.flow.json"

default: check

# Typecheck, then run every test with the 80% coverage gate.
check: typecheck test

typecheck:
    bunx tsc -p tsconfig.json

test:
    node --test --experimental-test-coverage --test-coverage-include='skill/**' --test-coverage-lines=80 --test-coverage-branches=80 --test-coverage-functions=80 'test/*.test.mjs'

# Render each example to .illustrate-it/ as HTML. Render the flow example as SVG too.
example:
    mkdir -p .illustrate-it
    node {{skill}}/bin/illustrate.mjs render {{example}} .illustrate-it/web-app.html
    node {{skill}}/bin/illustrate.mjs render {{example}} .illustrate-it/web-app.svg
    node {{skill}}/bin/illustrate.mjs render {{skill}}/examples/checkout.sequence.json .illustrate-it/checkout.html
    node {{skill}}/bin/illustrate.mjs render {{skill}}/examples/order.state.json .illustrate-it/order.html
    node {{skill}}/bin/illustrate.mjs render {{skill}}/examples/shop.erd.json .illustrate-it/shop.html

# Render the example again after each change to a file in the skill package.
dev:
    mkdir -p .illustrate-it
    node --watch-path={{skill}} {{skill}}/bin/illustrate.mjs render {{example}} .illustrate-it/web-app.html

# Set the version in package.json, SKILL.md, and cli.mjs. Example: just version 1.0.3
version number:
    echo "{{number}}" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+$'
    sed -i -E 's/^(  "version": ")[^"]+/\1{{number}}/' package.json
    sed -i -E 's/^(  version: ")[^"]+/\1{{number}}/' {{skill}}/SKILL.md
    sed -i -E 's/^(export const VERSION = ")[^"]+/\1{{number}}/' {{skill}}/src/cli.mjs
    grep -q '"version": "{{number}}"' package.json
    node --test test/version.test.mjs

# Build the Agensi package: one script, the documents, and the examples. Write dist/illustrate-it-agensi.zip.
package-agensi:
    node tools/agensi.mjs dist/agensi
    rm -f dist/illustrate-it-agensi.zip
    cd dist/agensi && zip -r -X ../illustrate-it-agensi.zip illustrate-it
