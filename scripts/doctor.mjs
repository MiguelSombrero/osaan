#!/usr/bin/env node
// `make doctor`: every prerequisite of make verify and make cluster-verify, checked read-only
// (prerequisites.mjs). It installs, cleans up and restarts nothing, and runs without a cluster:
// what needs one is then reported as unchecked. Exits 1 when a prerequisite failed.
import { fileURLToPath } from 'node:url';
import { planDoctor, runPrerequisites } from './prerequisites.mjs';

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { stopped, probes } = await runPrerequisites(planDoctor(), { print: (text) => console.log(text) });
  const width = Math.max(...probes.map((p) => p.probe.length));
  console.log(`\n${'PROBE'.padEnd(width)}  RESULT     MS`);
  for (const { probe, result, ms } of probes) console.log(`${probe.padEnd(width)}  ${result.padEnd(9)}  ${ms}`);
  process.exit(stopped ? 1 : 0);
}
