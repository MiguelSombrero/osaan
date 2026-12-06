// Renders an Osaan app the way ArgoCD does, from the app chart and the value
// files that its ApplicationSet lists, and returns the manifests parsed, for the
// tests of what the chart and the environment's values give each app.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { applicationsIn, parseDocuments } from './memory-budget.mjs';
import { readYaml, readYamlDocuments } from './test-support/read-yaml.mjs';

const root = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));

export const APP_CHART = 'charts/osaan-app';

const applicationsOf = (file) => applicationsIn(readYamlDocuments(root(`argocd/apps/${file}`)));
const APPLICATIONS = {
  services: applicationsOf('microservices-appset.yaml'),
  uis: applicationsOf('ui-appset.yaml'),
};

// The Applications of both ApplicationSets, by name.
export const OSAAN_APPLICATIONS = [...APPLICATIONS.services, ...APPLICATIONS.uis];
export const APP_NAMES = OSAAN_APPLICATIONS.map((a) => a.metadata.name);
export const SERVICES = APPLICATIONS.services.map((a) => a.metadata.name);
export const UIS = APPLICATIONS.uis.map((a) => a.metadata.name);

export function applicationOf(app) {
  const found = OSAAN_APPLICATIONS.find((a) => a.metadata.name === app);
  if (!found) throw new Error(`no ApplicationSet declares ${app}`);
  return found;
}

// The files an app's values come from, in the order ArgoCD gives them to Helm.
export const valueFiles = (app) => applicationOf(app).spec.source.helm.valueFiles.map((file) => root(file.replace(/^\//, '')));

const merge = (base, over) => {
  if (!over || typeof over !== 'object' || Array.isArray(over)) return over ?? base;
  const out = { ...base };
  for (const [key, value] of Object.entries(over)) {
    out[key] = value && typeof value === 'object' && !Array.isArray(value) ? merge(base?.[key] ?? {}, value) : value;
  }
  return out;
};

// An app's values as Helm merges them: maps are merged, lists are replaced.
export const effectiveValues = (app, chart = readYaml(root(`${APP_CHART}/values.yaml`))) =>
  valueFiles(app).map((file) => readYaml(file)).reduce(merge, chart);

// `setString` values are passed as strings, as Argo CD passes a parameter with
// forceString. The chart has no default image tag, so a render that is given no
// image.tag runs the placeholder tag `test`.
export function renderApp(app, { set = [], setString = [], values = [] } = {}) {
  if (![...set, ...setString].some((value) => value.startsWith('image.tag='))) setString = ['image.tag=test', ...setString];
  const { source, destination } = applicationOf(app).spec;
  const manifest = execFileSync('helm', [
    'template', app, root(source.path), '--namespace', destination.namespace,
    ...valueFiles(app).flatMap((file) => ['-f', file]),
    ...values.flatMap((file) => ['-f', file]),
    ...set.flatMap((value) => ['--set', value]),
    ...setString.flatMap((value) => ['--set-string', value]),
  ], { encoding: 'utf8' });
  return parseDocuments(manifest);
}

const only = (documents, kind) => documents.find((d) => d.kind === kind);

export const renderDeployment = (app, options) => only(renderApp(app, options), 'Deployment');
export const renderService = (app, options) => only(renderApp(app, options), 'Service');
export const renderConfigMap = (app, options) => only(renderApp(app, options), 'ConfigMap');
