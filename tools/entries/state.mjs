#!/usr/bin/env node
// The entry of the Agensi script for state documents. tools/agensi.mjs joins it with the modules that it imports.
import {
  createBuilder,
  pipeline,
} from "../../skill/illustrate-it/src/builder.mjs";
import { main } from "../../skill/illustrate-it/src/cli.mjs";
import { drawState } from "../../skill/illustrate-it/src/state/draw.mjs";
import { validateState } from "../../skill/illustrate-it/src/state/validate.mjs";

await main(
  createBuilder(new Map([["state", pipeline(validateState, drawState)]])),
);
