import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const SCRIPTS = fileURLToPath(new URL('.', import.meta.url));

test('a checker started through a symlinked path still checks', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'main-script-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  symlinkSync(SCRIPTS, join(dir, 'scripts'));
  const result = spawnSync(process.execPath, [join(dir, 'scripts', 'check-gitops-layout.mjs')], { encoding: 'utf8' });
  assert.match(result.stdout + result.stderr, /^gitops layout: /m);
});
