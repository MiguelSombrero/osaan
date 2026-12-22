#!/usr/bin/env node
// `make cluster-reset`: puts every ArgoCD app and TestTrigger back to what dev declares.
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { summarize } from './cluster-status.mjs';
import { ROOT_APP } from './lib/argocd.mjs';
import { git, gitPaths } from './lib/git.mjs';
import { kubectl, patch, sh, toObjects, waitFor } from './lib/kubernetes.mjs';
import { runMain } from './lib/main-script.mjs';
import { triggerOps } from './lib/test-triggers.mjs';
import { acquire } from './locks.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ENVIRONMENT = 'environments/osaan-dev';

async function main() {
  // Alone takes over the lock of an owner that died with the cluster changed.
  const lock = acquire({ command: 'cluster-reset', cluster: true, takeOver: true });
  try {
    await restoreFromDev();
    return 0;
  } finally {
    lock.release();
  }
}

async function restoreFromDev() {
  const log = (msg) => console.log(`\n=== cluster-reset: ${msg}`);
  log('fetch origin dev');
  try {
    sh('git', ['fetch', '--quiet', 'origin', 'dev']);
  } catch (err) {
    console.error(`warning: ${err.message}; using the origin/dev already fetched`);
  }
  const fromDev = (path) => git(ROOT, ['show', `origin/dev:${path}`]);

  log('delete workflow copies');
  kubectl(['-n', 'testkube', 'delete', 'testworkflow', '-l', 'app.kubernetes.io/managed-by=cluster-verify', '--ignore-not-found']);

  log(`restore the sync policy of ${ROOT_APP}`);
  const [root] = toObjects(fromDev('argocd/app-of-apps.yaml'));
  patch('application', ROOT_APP, { spec: { syncPolicy: root.spec.syncPolicy } });

  const files = gitPaths(ROOT, ['ls-tree', '-r', '--name-only', 'origin/dev', 'argocd/apps/']).filter((f) => /\.ya?ml$/.test(f));
  const declared = toObjects(files.map(fromDev).join('\n---\n')).filter((o) => o.kind === 'ApplicationSet');
  const live = JSON.parse(kubectl(['-n', 'argocd', 'get', 'applications', '-o', 'json'], { capture: true })).items;
  for (const appset of declared) {
    log(`restore ${appset.metadata.name} and its apps`);
    patch('applicationset', appset.metadata.name, {
      spec: { ignoreApplicationDifferences: appset.spec.ignoreApplicationDifferences ?? null },
    });
    const children = live.filter((a) => a.metadata.ownerReferences?.some((r) => r.kind === 'ApplicationSet' && r.name === appset.metadata.name));
    for (const app of children) patch('application', app.metadata.name, { spec: { syncPolicy: appset.spec.template.spec.syncPolicy } });
  }

  const restoreTriggers = async () => {
    log('restore the TestTriggers');
    const manifests = gitPaths(ROOT, ['ls-tree', '-r', '--name-only', 'origin/dev', `${ENVIRONMENT}/testkube/`]).filter((f) => /\.ya?ml$/.test(f));
    triggerOps().restoreDeclaredTriggers(toObjects(manifests.map(fromDev).join('\n---\n')));
  };

  log('hard-refresh every app and wait until all are Synced and Healthy');
  kubectl(['-n', 'argocd', 'annotate', 'applications', '--all', 'argocd.argoproj.io/refresh=hard', '--overwrite'], { capture: true });
  await sleep(5000);
  let rows = [];
  try {
    await waitFor(10 * 60, () => {
      const status = summarize(JSON.parse(kubectl(['get', 'applications.argoproj.io', '-A', '-o', 'json'], { capture: true })));
      rows = status.rows;
      return status.ok ? null : `not Synced and Healthy: ${status.notReady.join(', ')}`;
    });
  } finally {
    for (const r of rows) console.log(`${r.name.padEnd(30)}  ${r.sync.padEnd(10)}  ${r.health}`);
    // Last, so dev's images coming back do not start the workflows.
    await restoreTriggers();
  }
}

runMain(import.meta.url, 'cluster-reset', main, { failure: 2 });
