#!/usr/bin/env node
// The entry of the Agensi script for sequence documents. tools/agensi.mjs joins it with the modules that it imports.
import {
  createBuilder,
  pipeline,
} from "../../skill/illustrate-it/src/builder.mjs";
import { main } from "../../skill/illustrate-it/src/cli.mjs";
import { drawSequence } from "../../skill/illustrate-it/src/sequence/draw.mjs";
import { validateSequence } from "../../skill/illustrate-it/src/sequence/validate.mjs";

await main(
  createBuilder(
    new Map([["sequence", pipeline(validateSequence, drawSequence)]]),
  ),
);
