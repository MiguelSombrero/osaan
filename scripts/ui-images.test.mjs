// The UI images run as a numeric non-root user, and the osaan-ui chart runs
// their pods as that user with no privilege escalation and every capability
// dropped. All UI images start from pinned base images and exclude host
// node_modules. The Node bases and workflows share the root Node major.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { renderDeployment } from './render-chart.mjs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

const UI_APPS = [
  { app: 'osaan-ui', dockerfile: 'ui/osaan-ui/Dockerfile' },
  { app: 'osaan-admin-backend', dockerfile: 'ui/osaan-admin-ui/backend/Dockerfile' },
  { app: 'osaan-admin-ui', dockerfile: 'ui/osaan-admin-ui/frontend/Dockerfile' },
];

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

// A base image is pinned when its tag names a full x.y.z version (and, for an
// Alpine variant, the Alpine release), or when it is given by digest.
const PINNED = /^[\w.\/-]+(?::\d+\.\d+\.\d+(?:-alpine\d+\.\d+)?)?(?:@sha256:[0-9a-f]{64})?$/;
const isPinned = (image) => PINNED.test(image) && /:\d|@sha256:/.test(image);

function unpinnedBases(dockerfile) {
  const all = stages(dockerfile);
  const names = new Set(all.map((s) => s.name).filter(Boolean));
  return all.map((s) => s.image).filter((image) => !names.has(image) && !isPinned(image));
}

// The final stage's USER as [uid, gid], or null; Kubernetes can only tell a
// user is not root when it is numeric.
function imageUser(dockerfile) {
  const users = (stages(dockerfile).at(-1)?.lines ?? []).filter((l) => /^USER\s/i.test(l));
  const user = users.at(-1)?.split(/\s+/)[1];
  const numeric = user?.match(/^([1-9]\d*)(?::([1-9]\d*))?$/);
  return numeric ? [Number(numeric[1]), Number(numeric[2] ?? numeric[1])] : null;
}

test('a base image is pinned only by a full version or a digest', () => {
  for (const image of ['node:24.22.3-alpine3.24', 'nginx:1.30.8-alpine3.24', 'nginx:1.30.8', `nginx@sha256:${'a'.repeat(64)}`]) {
    assert.ok(isPinned(image), image);
  }
  for (const image of ['nginx', 'nginx:latest', 'nginx:alpine', 'nginx:stable-alpine', 'node:24-alpine', 'node:24.22-alpine', 'node:24.22.3-alpine']) {
    assert.ok(!isPinned(image), image);
  }
  assert.deepEqual(unpinnedBases('FROM node:24.22.3-alpine3.24 AS build\nFROM build\nFROM nginx:alpine'), ['nginx:alpine']);
});

test('only a numeric non-root USER in the final stage counts', () => {
  assert.deepEqual(imageUser('FROM a\nUSER 1000'), [1000, 1000]);
  assert.deepEqual(imageUser('FROM a\nUSER 101:101'), [101, 101]);
  for (const dockerfile of ['FROM a', 'FROM a\nUSER node', 'FROM a\nUSER 0', 'FROM a\nUSER 1000:0', 'FROM a\nUSER 1000\nUSER root', 'FROM a\nUSER 1000\nFROM b']) {
    assert.equal(imageUser(dockerfile), null, dockerfile);
  }
});

// Whether a .dockerignore keeps the context's top-level node_modules out of
// the build: the last pattern that matches it decides, as Docker does.
function ignoresNodeModules(dockerignore) {
  let ignored = false;
  for (const line of dockerignore.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))) {
    const negated = line.startsWith('!');
    const pattern = (negated ? line.slice(1) : line).replace(/^\/+|\/+$/g, '');
    if (['node_modules', '**/node_modules', '*', '**'].includes(pattern)) ignored = !negated;
  }
  return ignored;
}

test('a .dockerignore excludes node_modules only when its last matching rule says so', () => {
  for (const file of ['node_modules', '/node_modules/', '**/node_modules', '.git\nnode_modules\n.next', '*\n!src', '# c\nnode_modules\n!src']) {
    assert.ok(ignoresNodeModules(file), file);
  }
  for (const file of ['', '# node_modules', '.next', 'node_modules\n!node_modules', 'src/node_modules', 'node_modules_old']) {
    assert.ok(!ignoresNodeModules(file), file);
  }
});

for (const { app, dockerfile } of UI_APPS) {
  test(`${app}: the build context excludes host node_modules`, () => {
    const dir = dockerfile.replace(/Dockerfile$/, '');
    assert.ok(ignoresNodeModules(read(`${dir}.dockerignore`)), `${dir}.dockerignore must exclude node_modules`);
  });
}

for (const { app, dockerfile } of UI_APPS) {
  test(`${app}: the image starts from pinned base images`, () => {
    assert.deepEqual(unpinnedBases(read(dockerfile)), []);
  });
}

test('UI images and both workflows use the Node major in .node-version', () => {
  const major = read('.node-version').trim();
  assert.match(major, /^[1-9]\d*$/, '.node-version must name a major');

  for (const { dockerfile } of UI_APPS) {
    const nodeImages = stages(read(dockerfile)).map(({ image }) => image).filter(image => /^node(?:[:@]|$)/.test(image));
    assert.ok(nodeImages.length, `${dockerfile} must have a Node base`);
    for (const image of nodeImages) {
      assert.equal(image.match(/^node:(\d+)\./)?.[1], major, `${dockerfile}: ${image} must use Node ${major}`);
    }
  }

  for (const name of ['build', 'verify']) {
    const workflow = `.github/workflows/${name}.yml`;
    const setups = read(workflow).split(/(?=^ {6}- )/m)
      .filter(step => /^\s*(?:- )?uses:\s*['"]?actions\/setup-node@/m.test(step));
    assert.ok(setups.length, `${workflow} must set up Node`);
    for (const step of setups) {
      assert.match(step, /^\s*node-version-file:\s*(?:\.node-version|"\.node-version"|'\.node-version')\s*(?:#.*)?$/m, workflow);
      assert.doesNotMatch(step, /^\s*node-version:/m, `${workflow}: node-version overrides .node-version`);
    }
  }
});

for (const { app, dockerfile } of UI_APPS) {
  test(`${app}: the pod runs as the image's non-root user with all capabilities dropped`, () => {
    const user = imageUser(read(dockerfile));
    assert.ok(user, `${dockerfile} must end with a numeric non-root USER`);
    const pod = renderDeployment(app, { chart: 'osaan-ui' }).spec.template.spec;
    assert.deepEqual(
      { runAsNonRoot: pod.securityContext?.runAsNonRoot, runAsUser: pod.securityContext?.runAsUser, runAsGroup: pod.securityContext?.runAsGroup },
      { runAsNonRoot: true, runAsUser: user[0], runAsGroup: user[1] },
    );
    const container = pod.containers.find(({ name }) => name === app);
    assert.equal(container.securityContext?.allowPrivilegeEscalation, false);
    assert.deepEqual(container.securityContext?.capabilities?.drop, ['ALL']);
    assert.equal(container.securityContext?.capabilities?.add, undefined);
  });
}

test('the admin frontend listens on unprivileged port 8080, and the chart follows it', () => {
  const listens = [...read('ui/osaan-admin-ui/frontend/nginx.conf.template').matchAll(/^\s*listen\s+(\S+?);/gm)].map((m) => m[1]);
  assert.deepEqual(listens, ['8080']);
  assert.match(read('ui/osaan-admin-ui/frontend/Dockerfile'), /^EXPOSE 8080$/m);
  const container = renderDeployment('osaan-admin-ui', { chart: 'osaan-ui' }).spec.template.spec.containers[0];
  assert.deepEqual(container.ports, [{ containerPort: 8080 }]);
  assert.equal(container.readinessProbe.httpGet.port, 8080);
  assert.equal(container.livenessProbe.httpGet.port, 8080);
});
