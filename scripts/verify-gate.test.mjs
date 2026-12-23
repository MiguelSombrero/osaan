// Runs the shell of `verify-passed`, the one required check, as GitHub would fill it in.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parseYaml } from './lib/yaml.mjs';

const workflow = parseYaml(readFileSync(new URL('../.github/workflows/verify.yml', import.meta.url), 'utf8'));
const gate = workflow.jobs['verify-passed'];

const PASSING = { plan: 'success', verify: 'success', 'task-status': 'success', vulnerabilities: 'success', browser: 'success' };

function passes(results, suites = '[{"app":"osaan-ui","shard":"1/4"}]', event = 'pull_request') {
  const all = { ...PASSING, ...results };
  const fill = (text) =>
    String(text).replace(/\$\{\{\s*needs\.([\w-]+)\.(result|outputs\.browser-suites)\s*\}\}/g, (_, job, field) => {
      assert.ok(gate.needs.includes(job), `verify-passed reads ${job} without needing it`);
      return field === 'result' ? all[job] : suites;
    });
  const env = Object.fromEntries(Object.entries(gate.steps[0].env ?? {}).map(([name, value]) => [name, fill(value)]));
  const run = fill(gate.steps[0].run);
  assert.doesNotMatch(run + Object.values(env).join(), /\$\{\{/);
  return spawnSync('bash', ['-e', '-c', run], { env: { ...process.env, GITHUB_EVENT_NAME: event, ...env } }).status === 0;
}

test('any job that failed or was cancelled fails the gate', () => {
  assert.equal(passes({}), true);
  for (const job of Object.keys(PASSING)) {
    for (const result of ['failure', 'cancelled']) assert.equal(passes({ [job]: result }), false, `${job} ${result}`);
  }
});

test('skipped browser jobs pass only when no suite was planned', () => {
  assert.equal(passes({ browser: 'skipped' }, '[]'), true);
  // GitHub skips them when `maven-cache` fails, which leaves the change untested.
  assert.equal(passes({ browser: 'skipped' }), false);
});

test('a skipped scan passes only outside a pull request', () => {
  assert.equal(passes({ vulnerabilities: 'skipped' }, '[]', 'push'), true);
  // GitHub skips it when `maven-cache` fails, which leaves the dependencies unscanned.
  assert.equal(passes({ vulnerabilities: 'skipped' }, '[]'), false);
});
