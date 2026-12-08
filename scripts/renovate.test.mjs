import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const RENOVATE = 'renovate@45.15.3';

function cli(command, args, logFormat) {
  const result = spawnSync('npm', ['exec', '--yes', `--package=${RENOVATE}`, '--', command, ...args], {
    cwd: ROOT,
    env: { ...process.env, LOG_FORMAT: logFormat, LOG_LEVEL: 'info' },
    encoding: 'utf8',
  });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, `${command} failed\n${result.stdout}${result.stderr}`);
  return result.stdout;
}

test('Renovate validates the repository configuration', () => {
  cli('renovate-config-validator', ['--strict', '--no-global', 'renovate.json'], 'pretty');
});

test('Renovate reads the dependency pins used by the checkout', () => {
  const output = cli('renovate', ['--platform=local', '--dry-run=extract'], 'json');
  const logs = output.trim().split('\n').map((line) => JSON.parse(line));
  const result = logs.findLast((line) => line.packageFiles);
  assert.ok(result, 'Renovate returned no extracted package files');

  const files = execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8' }).split('\0');
  const dependencies = (manager, file) => result.packageFiles[manager]?.find((entry) => entry.packageFile === file)?.deps ?? [];

  for (const [manager, pattern] of [
    ['npm', /(?:^|\/)package\.json$/],
    ['maven', /(?:^|\/)pom\.xml$/],
    ['dockerfile', /(?:^|\/)Dockerfile$/],
  ]) {
    for (const file of files.filter((name) => pattern.test(name))) {
      assert.ok(dependencies(manager, file).some((dep) => dep.currentValue && !dep.skipReason), `${manager}: ${file}`);
    }
  }

  assert.deepEqual(dependencies('docker-compose', 'docker-compose.yaml').map((dep) => dep.depName).sort(),
    ['axllent/mailpit', 'postgres', 'quay.io/keycloak/keycloak', 'rabbitmq', 'valkey/valkey']);

  for (const [manager, file, name] of [
    ['kubernetes', 'environments/osaan-dev/platform/mail-server/mailpit.yaml', 'axllent/mailpit'],
    ['kubernetes', 'environments/osaan-dev/platform/rabbitmq/rabbitmq.yaml', 'rabbitmq'],
    ['kubernetes', 'environments/osaan-dev/keycloak-realm/sync-job.yaml', 'quay.io/keycloak/keycloak'],
    ['regex', 'environments/osaan-dev/platform/postgres/postgres.yaml', 'ghcr.io/cloudnative-pg/postgresql'],
    ['regex', 'environments/osaan-dev/operators/keycloak/kustomization.yaml', 'keycloak/keycloak-k8s-resources'],
    ['regex', 'argocd/apps/valkey-app.yaml', 'valkey/valkey'],
  ]) {
    assert.ok(dependencies(manager, file).some((dep) => dep.depName === name && dep.currentValue), `${file}: ${name}`);
  }

  for (const file of files.filter((name) => /^\.github\/workflows\/.*\.ya?ml$/.test(name))) {
    assert.ok(dependencies('github-actions', file).some((dep) =>
      /^[0-9a-f]{40}$/.test(dep.currentDigest) && /^v\d+\.\d+\.\d+$/.test(dep.currentValue)), file);
  }

  for (const file of files.filter((name) => /^argocd\/apps\/.*\.yaml$/.test(name))) {
    const source = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    const charts = [...source.matchAll(/^    chart: (\S+)$/gm)].map((match) => match[1]);
    const extracted = dependencies('argocd', file).filter((dep) => dep.datasource === 'helm' && dep.currentValue);
    assert.deepEqual(extracted.map((dep) => dep.depName).sort(), charts.sort(), file);
  }

  const playwright = dependencies('npm', 'e2e/package.json').find((dep) => dep.depName === '@playwright/test');
  assert.ok(playwright, 'e2e/package.json must provide the Playwright release');
  for (const file of ['cluster-smoke.yaml', 'osaan-admin-ui-e2e.yaml', 'osaan-ui-e2e.yaml']) {
    const image = dependencies('regex', `environments/osaan-dev/testkube/${file}`).find((dep) =>
      dep.depName === 'mcr.microsoft.com/playwright');
    assert.ok(image, `${file} must provide the version in the Playwright image tag`);
    assert.equal(image.datasource, playwright.datasource, file);
    assert.equal(image.packageName, playwright.packageName, file);
    assert.equal(image.currentValue, playwright.currentValue, file);
  }
});

test('Renovate opens up to five weekly PRs after the release cooldown and leaves merging to the maintainer', () => {
  const config = JSON.parse(readFileSync(new URL('../renovate.json', import.meta.url), 'utf8'));
  assert.equal(config.timezone, 'Europe/Helsinki');
  assert.deepEqual(config.schedule, ['* 6-11 * * 1']);
  assert.equal(config.updateNotScheduled, false);
  // A security fix does not wait for that window or for the cooldown.
  assert.equal(config.vulnerabilityAlerts.enabled, true);
  assert.equal(config.prConcurrentLimit, 5);
  assert.equal(config.minimumReleaseAge, '3 days');
  assert.equal(config.minimumReleaseAgeBehaviour, 'timestamp-required');
  assert.equal(config.internalChecksFilter, 'strict');
  assert.equal(config.automerge, false);
  assert.equal(config.dependencyDashboardApproval, false);
  assert.equal(config.separateMajorMinor, true);
  assert.equal(config.separateMultipleMajor, true);
  assert.deepEqual(config.baseBranchPatterns, ['dev']);
});
