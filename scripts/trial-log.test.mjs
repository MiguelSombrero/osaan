import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { appendTrial, readTrials } from './trial-log.mjs';

const entry = { task: '10-12', id: 'verify.tools', branch: 'iteration-10/x', ms: 42, chars: 0, result: 'ok' };

function logIn() {
  const dir = mkdtempSync(join(tmpdir(), 'trial-log-'));
  const file = join(dir, 'sub', 'trials.log');
  process.env.OSAAN_TRIAL_LOG = file;
  return file;
}

test('a line holds exactly the seven fields, one JSON object per line, appended', () => {
  const file = logIn();
  assert.equal(appendTrial(entry, { at: new Date('2026-12-21T08:00:00Z') }), true);
  assert.equal(appendTrial({ ...entry, id: 'verify.docker', result: 'stopped', chars: 120 }, { at: new Date('2026-12-21T08:00:01Z') }), true);
  const lines = readFileSync(file, 'utf8').split('\n').filter(Boolean);
  assert.equal(lines.length, 2);
  assert.deepEqual(JSON.parse(lines[0]), { at: '2026-12-21T08:00:00.000Z', ...entry });
  assert.deepEqual(Object.keys(JSON.parse(lines[1])), ['at', 'task', 'id', 'branch', 'ms', 'chars', 'result']);
});

test('free text never reaches the log: a value that is not a short token is dropped or cleaned', () => {
  const file = logIn();
  // Command output, a path or a credential cannot ride along in any field, nor in an extra one.
  assert.equal(appendTrial({ ...entry, result: 'Error: connect /Users/someone/.docker/run/docker.sock' }), false);
  assert.equal(appendTrial({ ...entry, id: 'token=abc123 secret' }), false);
  assert.equal(appendTrial({ ...entry, ms: 'a lot' }), false);
  assert.equal(appendTrial({ ...entry, output: 'secret', branch: 'a b\nc/d' }), true);
  const [line] = readFileSync(file, 'utf8').split('\n').filter(Boolean);
  const written = JSON.parse(line);
  assert.equal(written.output, undefined);
  assert.equal(written.branch, 'a_b_c/d');
});

test('a log that cannot be written is reported as false, never thrown', () => {
  const dir = mkdtempSync(join(tmpdir(), 'trial-log-'));
  writeFileSync(join(dir, 'file'), '');
  process.env.OSAAN_TRIAL_LOG = join(dir, 'file', 'trials.log'); // a directory below a file
  assert.equal(appendTrial(entry), false);
});

test('the reader prints the lines of a date range, both ends included, for one task if asked', () => {
  logIn();
  appendTrial(entry, { at: new Date('2026-12-20T23:59:59Z') });
  appendTrial(entry, { at: new Date('2026-12-21T00:00:00Z') });
  appendTrial({ ...entry, task: '10-13' }, { at: new Date('2026-12-22T12:00:00Z') });
  appendTrial(entry, { at: new Date('2026-12-23T00:00:00Z') });
  const days = (lines) => lines.map((l) => JSON.parse(l).at.slice(0, 10) + '/' + JSON.parse(l).task);
  assert.deepEqual(days(readTrials({ from: '2026-12-21', to: '2026-12-22' })), ['2026-12-21/10-12', '2026-12-22/10-13']);
  assert.deepEqual(days(readTrials({ from: '2026-12-21', to: '2026-12-31', task: '10-12' })), ['2026-12-21/10-12', '2026-12-23/10-12']);
  assert.equal(readTrials({}).length, 4);
});

test('the reader skips a line that is not one of ours and treats a missing log as empty', () => {
  const file = logIn();
  assert.deepEqual(readTrials({}), []);
  appendTrial(entry);
  writeFileSync(file, `not json\n${readFileSync(file, 'utf8')}{"at":1}\n`);
  assert.equal(readTrials({}).length, 1);
});

test('the command prints the range and refuses a malformed date', () => {
  const file = logIn();
  appendTrial(entry, { at: new Date('2026-12-21T08:00:00Z') });
  const env = { ...process.env, OSAAN_TRIAL_LOG: file };
  const run = (...args) => execFileSync(process.execPath, ['scripts/trial-log.mjs', ...args], { env, encoding: 'utf8' });
  assert.match(run('--from', '2026-12-21', '--to', '2026-12-21'), /"id":"verify.tools"/);
  assert.equal(run('--from', '2026-12-22'), '');
  assert.throws(() => run('--from', 'yesterday'), (err) => err.status === 2 && /YYYY-MM-DD/.test(err.stderr));
});
