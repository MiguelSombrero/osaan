import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { parse } from 'yaml';

const directory = new URL('../.github/workflows/', import.meta.url);
const workflow = file => parse(readFileSync(new URL(file, directory), 'utf8'));

test('existing commit tags bypass both image builders and manifest publication', () => {
  const { jobs } = workflow('build-image.yml');
  for (const name of ['service', 'build', 'publish']) {
    assert.ok(jobs[name].needs?.includes('lookup'), name);
    assert.match(jobs[name].if, /needs.lookup.outputs.digest == ''/, name);
  }
  assert.match(jobs.reuse.if, /needs.lookup.outputs.digest != ''/);
  assert.ok(jobs.reuse.steps.some(step => step.with?.['image-ref']?.includes('needs.lookup.outputs.digest')));
  assert.ok(jobs.reuse.steps.some(step => step.with?.name?.startsWith('pushed-')));
});

test('pull request jobs cannot write repository contents', () => {
  for (const file of readdirSync(directory).filter(name => /\.ya?ml$/.test(name))) {
    const { on, jobs, permissions } = workflow(file);
    if (!JSON.stringify(on).includes('"pull_request"')) continue;
    for (const [name, job] of Object.entries(jobs)) {
      if (job.if === "github.event_name == 'workflow_dispatch'") continue;
      const rights = job.permissions ?? permissions;
      assert.ok(rights !== 'write-all' && rights?.contents !== 'write', file + '/' + name);
    }
  }
});

test('only a missing tag permits a build when inspecting the registry', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'lookup-'));
  t.after(() => rmSync(cwd, { recursive: true }));
  const step = workflow('build-image.yml').jobs.lookup.steps.find(step => step.id === 'lookup');
  const digest = 'sha256:' + 'a'.repeat(64);
  function lookup(mock) {
    return spawnSync('bash', ['-e', '-c', `docker() { ${mock}; }\n${step.run}`], {
      cwd,
      env: { IMAGE: 'example/ui', GITHUB_SHA: 'abc', GITHUB_OUTPUT: 'output' },
    }).status;
  }
  assert.equal(lookup('echo "example/ui:abc: not found" >&2; return 1'), 0);
  assert.equal(lookup('echo "unauthorized" >&2; return 1'), 1);
  assert.equal(lookup('echo invalid'), 1);
  assert.equal(lookup('echo ' + digest), 0);
  assert.equal(readFileSync(join(cwd, 'output'), 'utf8'), 'digest=' + digest + '\n');
});
