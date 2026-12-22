#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMainScript } from './lib/main-script.mjs';
import { latestExecution, readExecutions } from './testkube-api.mjs';

export function planDownload(execution, dir) {
  return [
    'download', 'artifacts', execution.name, '--execution-id', execution.id,
    '--download-dir', dir, '--mask', 'playwright-report/.*',
  ];
}

export function findReport(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isFile() && entry.name === 'index.html') return dir;
    if (entry.isDirectory()) {
      const found = findReport(join(dir, entry.name));
      if (found) return found;
    }
  }
  return null;
}

function option(name) {
  const at = process.argv.indexOf(name);
  return at > -1 ? process.argv[at + 1] : undefined;
}

if (isMainScript(import.meta.url)) {
  const workflow = option('--workflow');
  const context = option('--context') ?? 'k3d-osaan-dev';
  if (!workflow) {
    console.error('Usage: make test-report WORKFLOW=<name>   (node scripts/test-report.mjs --workflow <name>)');
    process.exit(2);
  }
  const run = latestExecution(readExecutions(context, workflow));
  if (!run) {
    console.error(`${workflow} has no execution yet.`);
    process.exit(1);
  }
  const dir = mkdtempSync(join(tmpdir(), `test-report-${workflow}-`));
  // Pins Testkube's CLI to the cluster without changing the user's context.
  const kubeconfig = join(dir, 'kubeconfig');
  writeFileSync(kubeconfig, execFileSync('kubectl', ['--context', context, 'config', 'view', '--minify', '--flatten'], { encoding: 'utf8' }), { mode: 0o600 });
  const reports = join(dir, 'reports');
  try {
    execFileSync('testkube', planDownload(run, reports), { stdio: 'inherit', env: { ...process.env, KUBECONFIG: kubeconfig } });
  } finally {
    rmSync(kubeconfig, { force: true }); // it holds the cluster's credentials
  }
  const report = findReport(reports);
  if (!report) {
    console.error(`${run.name} (${run.result?.status}) uploaded no Playwright report.`);
    process.exit(1);
  }
  console.log(`${run.name}: ${run.result?.status}; opening ${report}`);
  execFileSync('npx', ['playwright', 'show-report', report], {
    stdio: 'inherit',
    cwd: fileURLToPath(new URL('../e2e', import.meta.url)),
  });
}
