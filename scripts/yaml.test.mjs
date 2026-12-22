import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseYaml } from './lib/yaml.mjs';

test('YAML is read as the cluster reads it', () => {
  assert.deepEqual(parseYaml('mode: 0555\nenabled: yes\nday: 2026-12-22\ntime: 12:30\n'), { mode: 0o555, enabled: true, day: '2026-12-22', time: '12:30' });
});
