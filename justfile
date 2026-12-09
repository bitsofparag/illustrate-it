skill := "skill/illustrate-it"
example := skill / "examples/web-app.flow.json"

default: check

# Typecheck, then run every test with the 80% coverage gate.
check: typecheck test

typecheck:
    bunx tsc -p tsconfig.json

test:
    node --test --experimental-test-coverage --test-coverage-include='skill/**' --test-coverage-lines=80 --test-coverage-branches=80 --test-coverage-functions=80 'test/*.test.mjs'

# Render the example to .illustrate-it/web-app.html and .svg.
example:
    mkdir -p .illustrate-it
    node {{skill}}/bin/illustrate.mjs render {{example}} .illustrate-it/web-app.html
    node {{skill}}/bin/illustrate.mjs render {{example}} .illustrate-it/web-app.svg

# Render the example again after each change to a file in the skill package.
dev:
    mkdir -p .illustrate-it
    node --watch-path={{skill}} {{skill}}/bin/illustrate.mjs render {{example}} .illustrate-it/web-app.html
