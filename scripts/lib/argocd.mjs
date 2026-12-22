import { setTimeout as sleep } from 'node:timers/promises';
import { NAMESPACE } from './cluster.mjs';
import { getJson, patch } from './kubernetes.mjs';

export const ROOT_APP = 'osaan-apps';

export const isAutoSyncOn = (app) => Boolean(app.spec.syncPolicy?.automated) && app.spec.syncPolicy.automated.enabled !== false;

// Returns what puts it back. An ApplicationSet that still owned the field would
// turn it on again, which is checked for.
export async function disableAutoSync(name) {
  const app = getJson('application', name);
  if (!isAutoSyncOn(app)) {
    throw new Error(
      `auto-sync is already off for ${name}. Another cluster-verify may be running; if not, run make cluster-reset`,
    );
  }
  const { automated } = app.spec.syncPolicy;
  patch('application', name, { spec: { syncPolicy: { automated: null } } });
  const restore = async () => patch('application', name, { spec: { syncPolicy: { automated } } });
  try {
    await sleep(3000);
    if (isAutoSyncOn(getJson('application', name))) throw new Error(`auto-sync of ${name} was turned back on`);
  } catch (err) {
    await restore().catch(() => {});
    throw err;
  }
  return restore;
}

export function trackingId(app, object) {
  const group = object.apiVersion.includes('/') ? object.apiVersion.split('/')[0] : '';
  const namespace = object.metadata.namespace ?? NAMESPACE;
  return `${app}:${group}/${object.kind}:${namespace}/${object.metadata.name}`;
}

// Tracked as the app's own, so ArgoCD reverts and prunes them once auto-sync is back.
export function withTracking(app, objects) {
  return objects.map((object) => {
    const copy = structuredClone(object);
    copy.metadata.annotations = { ...copy.metadata.annotations, 'argocd.argoproj.io/tracking-id': trackingId(app, object) };
    return copy;
  });
}
