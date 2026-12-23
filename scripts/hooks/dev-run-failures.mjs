#!/usr/bin/env node
// Runs at session start (.claude/settings.json, .codex/hooks.json). Read-only, and
// silent about what it cannot read: a cluster that is off is no news.
import { execFile } from 'node:child_process';
import { CONTEXT } from '../lib/cluster.mjs';
import { isMainScript } from '../lib/main-script.mjs';
import { promisify } from 'node:util';
import { WORKFLOWS } from '../apps.mjs';
import { summarizeExecutions } from '../cluster-status.mjs';
import { executionsPath } from '../testkube-api.mjs';

const TIMEOUT_MS = 3_000;
// Enough to look past a run or two in progress.
const PAGE_SIZE = 5;
const FINISHED = new Set(['passed', 'failed', 'aborted', 'canceled']);

export function failureReport(entries) {
  const finished = entries.map(({ workflow, response }) => ({
    workflow,
    response: { results: (response?.results ?? []).filter((run) => FINISHED.has(run.result?.status)) },
  }));
  const { failed } = summarizeExecutions(finished);
  if (failed.length === 0) return null;
  return [
    'The latest finished Testkube run on dev did not pass:',
    ...failed.map((f) => `- ${f.workflow}: ${f.execution} ${f.status}`),
    'Read its report with make test-report WORKFLOW=<workflow>, and docs/common-failures.md first: a rollout or a sleeping Mac can fail a run.',
  ].join('\n');
}

async function readRuns() {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  const reads = WORKFLOWS.map(async (workflow) => {
    const { stdout } = await promisify(execFile)(
      'kubectl',
      ['--context', CONTEXT, 'get', '--raw', executionsPath(workflow, PAGE_SIZE)],
      { signal, killSignal: 'SIGKILL', maxBuffer: 64 * 1024 * 1024 },
    );
    return { workflow, response: JSON.parse(stdout) };
  });
  return (await Promise.allSettled(reads)).filter((r) => r.status === 'fulfilled').map((r) => r.value);
}

if (isMainScript(import.meta.url)) {
  const report = failureReport(await readRuns());
  if (report) {
    process.stdout.write(JSON.stringify({
      systemMessage: report,
      hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: report },
    }));
  }
}
