#!/usr/bin/env node
import { run } from "../src/cli.mjs";

const { exitCode, output } = await run(process.argv.slice(2), process.cwd());
process.stdout.write(`${JSON.stringify(output, null, 2)}\n`);
process.exitCode = exitCode;
