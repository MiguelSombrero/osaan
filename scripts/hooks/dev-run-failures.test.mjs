import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

const runs = (workflow, ...statuses) => ({
  results: statuses.map((status, i) => ({ name: `${workflow}-${statuses.length - i}`, number: statuses.length - i, result: { status } })),
});

// Runs the hook as each harness declares it, with a kubectl that is the given shell script.
function sessionStart(settings, kubectl) {
  const bin = mkdtempSync(join(tmpdir(), 'dev-run-failures-'));
  try {
    writeFileSync(join(bin, 'kubectl'), `#!/bin/sh\n${kubectl}\n`, { mode: 0o755 });
    const { hooks } = JSON.parse(readFileSync(join(ROOT, settings), 'utf8'));
    const [hook] = hooks.SessionStart
      .filter((entry) => new RegExp(entry.matcher).test('startup'))
      .flatMap((entry) => entry.hooks)
      .filter((h) => h.command.includes('dev-run-failures'));
    const started = Date.now();
    const result = spawnSync('/bin/sh', ['-c', hook.command], {
      cwd: ROOT,
      env: { ...process.env, CLAUDE_PROJECT_DIR: ROOT, PATH: `${bin}${delimiter}${process.env.PATH}` },
      encoding: 'utf8',
      input: '{}',
    });
    return { ...result, elapsed: Date.now() - started };
  } finally {
    rmSync(bin, { recursive: true, force: true });
  }
}

// kubectl's last argument is the API path, which names the workflow.
const answering = (byWorkflow) => [
  'for path; do :; done',
  'case "$path" in',
  ...Object.entries(byWorkflow).map(([workflow, response]) => `*/${workflow}/*) echo '${JSON.stringify(response)}' ;;`),
  'esac',
].join('\n');

for (const settings of ['.claude/settings.json', '.codex/hooks.json']) {
  test(`${settings}: a failed run is named to the user and the agent, also while a newer run is still going`, () => {
    const result = sessionStart(settings, answering({
      'cluster-smoke': runs('cluster-smoke', 'passed', 'failed'),
      'osaan-ui-e2e': runs('osaan-ui-e2e', 'running', 'failed', 'passed'),
      'osaan-admin-ui-e2e': runs('osaan-admin-ui-e2e', 'passed'),
    }));
    assert.equal(result.status, 0, result.stderr);
    const output = JSON.parse(result.stdout);
    assert.match(output.systemMessage, /osaan-ui-e2e: osaan-ui-e2e-2 failed/);
    assert.doesNotMatch(output.systemMessage, /cluster-smoke|osaan-admin-ui-e2e/);
    assert.deepEqual(output.hookSpecificOutput, { hookEventName: 'SessionStart', additionalContext: output.systemMessage });
  });
}

for (const [name, kubectl] of [
  ['every latest run passed', answering(Object.fromEntries(['cluster-smoke', 'osaan-ui-e2e', 'osaan-admin-ui-e2e'].map((w) => [w, runs(w, 'passed', 'failed')])))],
  ['the cluster is off', 'echo "connection refused" >&2; exit 1'],
  ['the cluster does not answer', 'exec sleep 30'],
]) {
  test(`it is silent, and soon done, when ${name}`, () => {
    const result = sessionStart('.claude/settings.json', kubectl);
    assert.deepEqual([result.status, result.stdout, result.stderr], [0, '', '']);
    assert.ok(result.elapsed < 8_000, `took ${result.elapsed} ms`);
  });
}
