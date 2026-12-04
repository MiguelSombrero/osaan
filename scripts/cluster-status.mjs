#!/usr/bin/env node
// Prints every ArgoCD application's sync and health status in k3d-osaan-dev, then
// each Testkube workflow's latest execution. Exits non-zero unless every
// application is Synced and Healthy and no workflow's latest execution failed.
// Usage: node scripts/cluster-status.mjs [--context <kube-context>]
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { declaredWorkflows, latestExecution, readExecutions } from './testkube-api.mjs';

// A latest execution that did not pass and is not on its way to: queued, starting,
// running and paused ones are still going.
const NOT_PASSED = new Set(['failed', 'aborted', 'canceled']);

export function summarize(list) {
  const rows = list.items
    .map((item) => ({
      name: item.metadata.name,
      sync: item.status?.sync?.status ?? 'Unknown',
      health: item.status?.health?.status ?? 'Unknown',
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const notReady = rows.filter((r) => r.sync !== 'Synced' || r.health !== 'Healthy').map((r) => r.name);
  // ArgoCD reports a manifest it could not build, such as a secret KSOPS cannot
  // decrypt, as a ComparisonError condition beside an Unknown sync status.
  const errors = list.items.flatMap((item) =>
    (item.status?.conditions ?? [])
      .filter((c) => c.type.endsWith('Error'))
      .map((c) => ({ name: item.metadata.name, type: c.type, message: c.message })),
  );
  return { rows, notReady, errors, ok: rows.length > 0 && notReady.length === 0 };
}

// entries: { workflow, response } as Testkube's API answered, or { workflow, error }.
export function summarizeExecutions(entries) {
  const rows = [];
  const failed = [];
  for (const { workflow, response, error } of entries) {
    if (error) {
      failed.push({ workflow, status: 'unreadable', execution: '', message: `${workflow}: could not read its executions: ${error}` });
      continue;
    }
    const run = latestExecution(response);
    const row = run
      ? { workflow, status: run.result?.status ?? 'unknown', execution: run.name, at: run.statusAt ?? '' }
      : { workflow, status: 'never run', execution: '', at: '' };
    rows.push(row);
    if (NOT_PASSED.has(row.status)) {
      failed.push({
        workflow,
        status: row.status,
        execution: row.execution,
        message: `${workflow}: latest execution ${row.execution} ${row.status} (${row.at}); open its report with: make test-report WORKFLOW=${workflow}`,
      });
    }
  }
  return { rows, failed, ok: failed.length === 0 };
}

function readWorkflowExecutions(context) {
  let names;
  try {
    names = declaredWorkflows(context);
  } catch (err) {
    return [{ workflow: 'testworkflows', error: String(err.stderr || err.message).trim() }];
  }
  return names.map((workflow) => {
    try {
      return { workflow, response: readExecutions(context, workflow) };
    } catch (err) {
      return { workflow, error: String(err.stderr || err.message).trim() };
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const contextFlag = process.argv.indexOf('--context');
  const context = contextFlag > -1 ? process.argv[contextFlag + 1] : 'k3d-osaan-dev';
  if (!context) {
    console.error('Usage: node scripts/cluster-status.mjs [--context <kube-context>]');
    process.exit(2);
  }
  const json = execFileSync(
    'kubectl',
    ['--context', context, 'get', 'applications.argoproj.io', '-A', '-o', 'json'],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  const { rows, notReady, errors, ok } = summarize(JSON.parse(json));
  const width = Math.max(4, ...rows.map((r) => r.name.length));
  console.log(`${'NAME'.padEnd(width)}  ${'SYNC'.padEnd(10)}  HEALTH`);
  for (const r of rows) console.log(`${r.name.padEnd(width)}  ${r.sync.padEnd(10)}  ${r.health}`);
  for (const e of errors) console.error(`${e.name}: ${e.type}: ${e.message}`);
  if (rows.length === 0) console.error('No ArgoCD applications found.');
  else if (!ok) console.error(`\nNot Synced and Healthy: ${notReady.join(', ')}`);

  const runs = summarizeExecutions(readWorkflowExecutions(context));
  if (runs.rows.length > 0) {
    const w = Math.max(8, ...runs.rows.map((r) => r.workflow.length));
    const s = Math.max(6, ...runs.rows.map((r) => r.status.length));
    console.log(`\n${'WORKFLOW'.padEnd(w)}  ${'LATEST'.padEnd(s)}  EXECUTION`);
    for (const r of runs.rows) console.log(`${r.workflow.padEnd(w)}  ${r.status.padEnd(s)}  ${r.execution}`);
  }
  for (const f of runs.failed) console.error(f.message);
  process.exit(ok && runs.ok ? 0 : 1);
}
