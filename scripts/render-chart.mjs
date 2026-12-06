// Renders an app's Deployment from its chart and returns it parsed, for the
// tests of what the charts give each app.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseYaml } from './test-support/read-yaml.mjs';

export const chartDir = (chart) => fileURLToPath(new URL(`../charts/${chart}`, import.meta.url));
// The values osaan-dev gives an app; the charts hold only defaults.
export const appValues = (app) => fileURLToPath(new URL(`../environments/osaan-dev/values/${app}.yaml`, import.meta.url));

export const SERVICES = [
  'employee-service',
  'skill-catalog-service',
  'competence-profile-service',
  'competence-matching-service',
];

// `setString` values are passed as strings, as Argo CD passes a parameter with
// forceString. The charts have no default image tag, so a render that is given
// no image.tag runs the placeholder tag `test`.
export function renderDeployment(app, { chart = 'osaan-microservice', set = [], setString = [] } = {}) {
  if (![...set, ...setString].some((value) => value.startsWith('image.tag='))) setString = ['image.tag=test', ...setString];
  // Let Helm parse its rendered YAML offline, without a cluster or a YAML package.
  const decoder = mkdtempSync(join(tmpdir(), 'render-chart-'));
  try {
    mkdirSync(join(decoder, 'templates'));
    writeFileSync(join(decoder, 'Chart.yaml'), 'apiVersion: v2\nname: decoder\nversion: 0.1.0\n');
    writeFileSync(join(decoder, 'templates/deployment.yaml'), '{{ .Values.deployment | fromYaml | mustToJson }}\n');
    const dir = chartDir(chart);
    const manifest = execFileSync('helm', [
      'template', app, dir, '-f', appValues(app),
      ...set.flatMap((value) => ['--set', value]),
      ...setString.flatMap((value) => ['--set-string', value]),
      '--show-only', 'templates/deployment.yaml',
    ], { encoding: 'utf8' });
    const rendered = join(decoder, 'deployment.yaml');
    writeFileSync(rendered, manifest);
    const json = execFileSync('helm', [
      'template', 'decoder', decoder, '--set-file', `deployment=${rendered}`,
    ], { encoding: 'utf8' });
    return JSON.parse(json.replace(/^---\r?\n# Source: [^\n]*\n/, ''));
  } finally {
    rmSync(decoder, { recursive: true, force: true });
  }
}

// Renders an app's Service from its chart and returns it parsed.
export function renderService(app, chart = 'osaan-microservice') {
  const manifest = execFileSync(
    'helm',
    ['template', app, chartDir(chart), '-f', appValues(app), '--set-string', 'image.tag=test', '--show-only', 'templates/service.yaml'],
    { encoding: 'utf8' },
  );
  return parseYaml(manifest.replace(/^---\r?\n# Source: [^\n]*\n/, ''));
}
