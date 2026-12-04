import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { findReport } from './test-report.mjs';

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
