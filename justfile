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

# Build the Agensi package: one script, the documents, and the examples. Write dist/illustrate-it-agensi.zip.
package-agensi:
    node tools/agensi.mjs dist/agensi
    rm -f dist/illustrate-it-agensi.zip
    cd dist/agensi && zip -r -X ../illustrate-it-agensi.zip illustrate-it
