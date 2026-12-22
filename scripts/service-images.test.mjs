import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { SERVICE_APPS, sourcePaths } from './apps.mjs';
import { renderDeployment, SERVICES } from './render-chart.mjs';
import { imageUser, stages } from './test-support/dockerfile.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DOCKERFILE = 'microservices/Dockerfile';
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

function imageProblems(dockerfile) {
  const all = stages(dockerfile);
  const problems = [];
  const names = new Set(all.map((s) => s.name).filter(Boolean));
  for (const { image } of all.filter((s) => !names.has(s.image))) {
    if (/jdk/i.test(image)) problems.push(`${image} is a JDK`);
    else if (!/^eclipse-temurin:\d+[^:]*-jre(-|$)/.test(image)) problems.push(`${image} is not a Temurin JRE`);
  }
  if (imageUser(dockerfile) === null) problems.push('the final stage sets no numeric non-root USER');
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

test('a user that is not numeric is a problem', () => {
  assert.match(imageProblems(GOOD.replace('USER 10001:10001', 'USER spring')).join(), /no numeric non-root USER/);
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
  for (const app of SERVICE_APPS) {
    assert.equal(app.dockerfile, DOCKERFILE, app.name);
    assert.ok(sourcePaths(app).includes(DOCKERFILE), `${app.name} is rebuilt when ${DOCKERFILE} changes`);
  }
  assert.match(read('.github/workflows/build-image.yml'), /context: \$\{\{ inputs\.context \}\}\n\s+file: \$\{\{ inputs\.dockerfile \}\}\n/);
});

test('CI pushes both architectures, with timestamps that keep unchanged layers unchanged', () => {
  const job = read('.github/workflows/build-image.yml').match(/^  service:\n(?:(?:    .*)?\n)+/m)[0];
  assert.match(job, /SOURCE_DATE_EPOCH: 0\n/);
  assert.match(job, /outputs: type=registry,rewrite-timestamp=true\n/);
  assert.match(job, /platforms: linux\/amd64,linux\/arm64\n/);
});

test("every service's pod runs the image's user", () => {
  const [uid, gid] = imageUser(read(DOCKERFILE));
  for (const service of SERVICES) {
    const { securityContext } = renderDeployment(service).spec.template.spec;
    assert.deepEqual(
      { runAsNonRoot: securityContext.runAsNonRoot, runAsUser: securityContext.runAsUser, runAsGroup: securityContext.runAsGroup },
      { runAsNonRoot: true, runAsUser: uid, runAsGroup: gid },
      service,
    );
  }
});
