#!/usr/bin/env node
import { main } from "../src/cli.mjs";
import { buildDrawing } from "../src/diagrams.mjs";

await main(buildDrawing);
