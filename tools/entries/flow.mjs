#!/usr/bin/env node
// The entry of the Agensi script for flow documents. tools/agensi.mjs joins it with the modules that it imports.
import {
  createBuilder,
  pipeline,
} from "../../skill/illustrate-it/src/builder.mjs";
import { main } from "../../skill/illustrate-it/src/cli.mjs";
import { drawFlow } from "../../skill/illustrate-it/src/flow/draw.mjs";
import { validateFlow } from "../../skill/illustrate-it/src/flow/validate.mjs";

await main(
  createBuilder(new Map([["flow", pipeline(validateFlow, drawFlow)]])),
);
