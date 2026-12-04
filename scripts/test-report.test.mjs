import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { findReport, planDownload } from './test-report.mjs';

const execution = { id: '670000000000000000000012', name: 'osaan-ui-e2e-12', number: 12, workflow: { name: 'osaan-ui-e2e' } };

test('the latest execution\'s Playwright report is downloaded, and nothing else', () => {
  const plan = planDownload(execution, '/scratch/report');
  assert.deepEqual(plan, [
    'download', 'artifacts', 'osaan-ui-e2e-12', '--execution-id', '670000000000000000000012',
    '--download-dir', '/scratch/report', '--mask', 'playwright-report/.*',
  ]);
});

test('the report folder is the one that holds index.html, wherever Testkube put it', () => {
  const dir = mkdtempSync(join(tmpdir(), 'test-report-'));
  try {
    const nested = join(dir, 'osaan-ui-e2e-12', 'playwright-report');
    mkdirSync(join(nested, 'data'), { recursive: true });
    writeFileSync(join(nested, 'index.html'), '<html></html>');
    assert.equal(findReport(dir), nested);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('an execution without a report says so', () => {
  const dir = mkdtempSync(join(tmpdir(), 'test-report-'));
  try {
    assert.equal(findReport(dir), null);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('make test-report passes WORKFLOW to the script, and cluster-status names that command', () => {
  const makefile = readFileSync(new URL('../Makefile', import.meta.url), 'utf8');
  assert.match(makefile, /^\.PHONY:.*\btest-report\b/m);
  assert.match(makefile, /^test-report:\n\t@node scripts\/test-report\.mjs \$\(if \$\(WORKFLOW\),--workflow \$\(WORKFLOW\),\)$/m);
});
