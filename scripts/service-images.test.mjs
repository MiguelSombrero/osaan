// Every service image comes from one definition that starts from a JRE and
// runs as a non-root user, and CI and the chart agree with it.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { APP_PATHS } from './changed-apps.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DOCKERFILE = 'microservices/Dockerfile';
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

// The stages of a Dockerfile: each FROM with the instructions that follow it.
function stages(dockerfile) {
  const found = [];
  const instructions = dockerfile.replace(/\\\r?\n/g, ' ').split('\n').map((l) => l.trim());
  for (const line of instructions.filter((l) => l && !l.startsWith('#'))) {
    const from = line.match(/^FROM\s+(?:--\S+\s+)*(\S+)(?:\s+AS\s+(\S+))?/i);
    if (from) found.push({ image: from[1], name: from[2], lines: [] });
    else found.at(-1)?.lines.push(line);
  }
  return found;
}

function imageUser(dockerfile) {
  const users = (stages(dockerfile).at(-1)?.lines ?? []).filter((l) => /^USER\s/i.test(l));
  return users.at(-1)?.split(/\s+/)[1] ?? null;
}

function imageProblems(dockerfile) {
  const all = stages(dockerfile);
  const problems = [];
  const names = new Set(all.map((s) => s.name).filter(Boolean));
  for (const { image } of all.filter((s) => !names.has(s.image))) {
    if (/jdk/i.test(image)) problems.push(`${image} is a JDK`);
    else if (!/^eclipse-temurin:\d+[^:]*-jre(-|$)/.test(image)) problems.push(`${image} is not a Temurin JRE`);
  }
  // Kubernetes can only tell that a user is not root when it is numeric.
  const user = imageUser(dockerfile);
  if (user === null) problems.push('the final stage sets no USER');
  else if (!/^[1-9]\d*(:[1-9]\d*)?$/.test(user)) problems.push(`USER ${user} is not a numeric non-root user`);
  // CI has no emulator, so nothing may execute in the target architecture.
  if (all.at(-1)?.lines.some((l) => /^RUN\s/i.test(l))) problems.push('the final stage has a RUN');
  return problems;
}

const GOOD = [
  'FROM --platform=$BUILDPLATFORM eclipse-temurin:25-jre-alpine-3.24 AS extract',
  'RUN java -version',
  'FROM eclipse-temurin:25-jre-alpine-3.24',
  'USER 10001:10001',
].join('\n');

test('a JRE image with a numeric non-root user passes', () => {
  assert.deepEqual(imageProblems(GOOD), []);
});

test('a JDK base is a problem, in either stage', () => {
  const jdk = (line) => GOOD.replace(line, line.replace('-jre-', '-jdk-'));
  for (const line of GOOD.split('\n').filter((l) => l.startsWith('FROM'))) {
    assert.match(imageProblems(jdk(line)).join(), /is a JDK/, line);
  }
  assert.match(imageProblems('FROM eclipse-temurin:25\nUSER 10001').join(), /is not a Temurin JRE/);
});

test('a missing, root or named user is a problem', () => {
  const withUser = (user) => imageProblems(GOOD.replace('USER 10001:10001', user)).join();
  assert.match(withUser(''), /sets no USER/);
  for (const user of ['USER root', 'USER 0', 'USER 0:0', 'USER 10001:0', 'USER spring', 'USER 10001\nUSER root']) {
    assert.match(withUser(user), /is not a numeric non-root user/, user);
  }
});

test('a USER in an earlier stage does not count', () => {
  const early = GOOD.replace('USER 10001:10001', '').replace('RUN java -version', 'USER 10001');
  assert.match(imageProblems(early).join(), /sets no USER/);
});

test('a RUN in the final stage is a problem', () => {
  assert.match(imageProblems(`${GOOD}\nRUN adduser app`).join(), /final stage has a RUN/);
});

test('one definition serves all four services', () => {
  const listed = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '--', 'microservices'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  // A deleted file stays listed until the deletion is staged.
  const dockerfiles = listed.split('\n').filter((f) => /Dockerfile[^/]*$/.test(f) && existsSync(`${ROOT}${f}`));
  assert.deepEqual(dockerfiles, [DOCKERFILE]);
});

test('the service image definition has a JRE base and a non-root user', () => {
  assert.deepEqual(imageProblems(read(DOCKERFILE)), []);
});

test('CI builds every service from that definition, and rebuilds all of them when it changes', () => {
  const workflow = read('.github/workflows/build.yml');
  assert.match(workflow, /context: \.\/microservices\/\$\{\{ matrix\.service \}\}\n\s+file: \.\/microservices\/Dockerfile\n/);
  for (const service of ['employee-service', 'skill-catalog-service']) {
    assert.ok(APP_PATHS[service].includes(DOCKERFILE), `${service} is rebuilt when ${DOCKERFILE} changes`);
  }
});

test('CI pushes both architectures, with timestamps that keep unchanged layers unchanged', () => {
  const job = read('.github/workflows/build.yml').match(/^  build-and-push-services:\n(?:(?:    .*)?\n)+/m)[0];
  assert.match(job, /SOURCE_DATE_EPOCH: 0\n/);
  assert.match(job, /outputs: type=registry,rewrite-timestamp=true\n/);
  assert.match(job, /platforms: linux\/amd64,linux\/arm64\n/);
});

test("the chart's pod security context runs the image's user", () => {
  const [uid, gid] = imageUser(read(DOCKERFILE)).split(':');
  const block = read('charts/osaan-microservice/values.yaml').match(/^podSecurityContext:\n((?: .*\n)+)/m)?.[1];
  assert.deepEqual(block?.trim().split(/\n\s+/), ['runAsNonRoot: true', `runAsUser: ${uid}`, `runAsGroup: ${gid}`]);
  const deployment = read('charts/osaan-microservice/templates/deployment.yaml');
  assert.match(deployment, /securityContext:\n\s+\{\{- toYaml \.Values\.podSecurityContext \| nindent 8 \}\}/);
});
