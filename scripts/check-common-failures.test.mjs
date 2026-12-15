import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkCommonFailures } from './check-common-failures.mjs';

const table = `## Failures

| ID | Seen | Cause status | Symptom | Cause | Fix |
|---|---|---|---|---|---|`;
const row = (id, seen = 'unknown', status = 'Confirmed') =>
  `| ${id} | ${seen} | ${status} | 503 | Gateway | Check logs |`;
const check = (...rows) => checkCommonFailures([table, ...rows].join('\n'));

test('undated incidents can gain dated recurrences, including two on one day', () => {
  const command = row('ports', 'unknown, 2028-02-29, 2028-02-29', 'Suspected')
    .replace('Check logs', 'Run `netstat -an \\| grep TIME_WAIT`');
  assert.deepEqual(check(row('http-503', 'unknown', 'Unknown'), command, row('node', '2026-12-06')), []);
});

test('reports the location of invalid and duplicate IDs, including the original row', () => {
  const errors = check(row('stale-cache'), row('Stale cache'), row('stale-cache'));
  assert.equal(errors.length, 2);
  assert.match(errors[0], /:6:.*ID/);
  assert.match(errors[1], /:7:.*stale-cache.*5/);
});

test('checks every date against the calendar and keeps known observations in order', () => {
  for (const seen of ['2026-2-01', '2026-02-29', '2028-04-31', '2026-13-01', '2026-01-03, bad', '2026-01-03, 2026-01-01']) {
    assert.match(check(row('ports', seen)).join('\n'), /:5:.*Seen/, seen);
  }
});

test('an unsupported cause status identifies the failing field', () => {
  assert.match(check(row('ports', 'unknown', 'Probably')).join('\n'), /:5:.*Cause status/);
});

test('a missing table, a legacy row or a misplaced pipe cannot silently bypass validation', () => {
  assert.ok(checkCommonFailures('## Failures\n').length);
  for (const malformed of ['| Symptom | Cause | Fix |', row('ports').replace('Gateway', 'A | B'), row('ports').slice(1), row('ports').replace('Gateway', '')]) {
    assert.match(check(malformed).join('\n'), /:5:/);
  }
});
