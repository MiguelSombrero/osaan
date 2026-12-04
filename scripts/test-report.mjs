#!/usr/bin/env node
// Downloads the Playwright report of a Testkube workflow's latest execution and
// opens it with `npx playwright show-report`.
// Usage: node scripts/test-report.mjs --workflow <name> [--context <kube-context>]
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { latestExecution, readExecutions } from './testkube-api.mjs';

// The arguments of `testkube download artifacts` for one execution's report.
export function planDownload(execution, dir) {
  return [
    'download', 'artifacts', execution.name, '--execution-id', execution.id,
    '--download-dir', dir, '--mask', 'playwright-report/.*',
  ];
}

// Where the download put the report: the folder under dir that holds index.html.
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

if (process.argv[1] === fileURLToPath(import.meta.url)) {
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
  // Testkube's CLI talks to the current kube context; pin it to the cluster
  // without changing the user's current context.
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
