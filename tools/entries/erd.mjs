#!/usr/bin/env node
// The entry of the Agensi script for erd documents. tools/agensi.mjs joins it with the modules that it imports.
import {
  createBuilder,
  pipeline,
} from "../../skill/illustrate-it/src/builder.mjs";
import { main } from "../../skill/illustrate-it/src/cli.mjs";
import { drawErd } from "../../skill/illustrate-it/src/erd/draw.mjs";
import { validateErd } from "../../skill/illustrate-it/src/erd/validate.mjs";

await main(createBuilder(new Map([["erd", pipeline(validateErd, drawErd)]])));
