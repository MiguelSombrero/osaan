#!/usr/bin/env node
// k3d is the only full-stack runtime and its versions are the source of truth.
// Fails when docker-compose.yaml runs anything but the shared infrastructure,
// an image whose version differs from what the k3d files declare, or a port
// published beyond the workstation's loopback address.
//
// Usage: node scripts/check-compose-versions.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const END = String.raw`(?: +#.*)?$`;
const line = (source) => new RegExp(source + END, 'm');

// One entry per Compose service: where k3d declares the version, and the image
// Compose must run for it.
export const COMPONENTS = [
  {
    service: 'osaan-db',
    file: 'environments/osaan-dev/platform/postgres/postgres.yaml',
    declared: line(String.raw`^ *imageName: *ghcr\.io/cloudnative-pg/postgresql:(\d+\.\d+)-\S+`),
    image: (version) => `postgres:${version}-alpine`,
  },
  {
    service: 'rabbitmq',
    file: 'environments/osaan-dev/platform/rabbitmq/rabbitmq.yaml',
    declared: line(String.raw`^ *image: *rabbitmq:(\d+\.\d+\.\d+\S*)`),
    image: (version) => `rabbitmq:${version}`,
  },
  {
    service: 'keycloak',
    file: 'environments/osaan-dev/operators/keycloak/kustomization.yaml',
    declared: line(String.raw`^ +- https://raw\.githubusercontent\.com/keycloak/keycloak-k8s-resources/(\d+\.\d+\.\d+)/kubernetes/kubernetes\.yml`),
    image: (version) => `quay.io/keycloak/keycloak:${version}`,
  },
  {
    service: 'osaan-valkey',
    file: 'argocd/apps/valkey-app.yaml',
    declared: line(String.raw`^ +image:\n +tag: *"(\d+\.\d+\.\d+)"`),
    image: (version) => `valkey/valkey:${version}-alpine`,
  },
  {
    service: 'mailpit',
    file: 'environments/osaan-dev/platform/mail-server/mailpit.yaml',
    declared: line(String.raw`^ *image: *axllent/mailpit:(v\d+\.\d+\.\d+)`),
    image: (version) => `axllent/mailpit:${version}`,
  },
];

// Compose publishes a port on every interface unless it names a host address,
// and the Wi-Fi then reaches the database and the broker.
const LOOPBACK = '127.0.0.1';

export function findProblems(services, read) {
  const problems = [];
  for (const [name, service] of Object.entries(services)) {
    for (const port of service?.ports ?? []) {
      if (port.host_ip !== LOOPBACK) {
        problems.push(`${name}: port ${port.published}:${port.target} is published on ${port.host_ip ?? 'every interface'}; bind it as "${LOOPBACK}:${port.published}:${port.target}"`);
      }
    }
  }
  const known = COMPONENTS.map((c) => c.service);
  for (const name of Object.keys(services)) {
    if (services[name] && !known.includes(name)) {
      problems.push(`${name}: not shared infrastructure; Compose runs only ${known.join(', ')}`);
    }
  }
  for (const { service, file, declared, image } of COMPONENTS) {
    if (!services[service]) {
      problems.push(`${service}: missing from docker-compose.yaml`);
      continue;
    }
    const content = read(file);
    const version = content.match(declared)?.[1];
    if (!version) {
      problems.push(`${service}: ${file} declares no exact version`);
      continue;
    }
    const actual = services[service].image ?? '(none)';
    if (actual !== image(version)) {
      problems.push(`${service}: image is ${actual}, expected ${image(version)} (k3d version in ${file})`);
    }
  }
  return problems;
}

export function composeServices() {
  // --profile '*' so a service cannot hide behind a profile.
  const args = ['compose', '-f', 'docker-compose.yaml', '--profile', '*', 'config', '--format', 'json'];
  return JSON.parse(execFileSync('docker', args, { cwd: ROOT, encoding: 'utf8' })).services;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const problems = findProblems(composeServices(), (file) => readFileSync(join(ROOT, file), 'utf8'));
    if (problems.length > 0) {
      console.error(`check-compose-versions:\n  ${problems.join('\n  ')}`);
      process.exit(1);
    }
    console.log('docker-compose.yaml: OK, the versions k3d declares');
  } catch (err) {
    console.error(`check-compose-versions: ${err.message}`);
    process.exit(2);
  }
}
