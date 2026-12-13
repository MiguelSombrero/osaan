import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { test } from 'node:test';

const SCRIPT = readFileSync(new URL('../setup-cluster.sh', import.meta.url), 'utf8');

// What the shell runs: no comment lines, continued lines joined.
const commands = (script) =>
  script
    .replace(/\\\r?\n\s*/g, ' ')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => !line.startsWith('#'))
    .join('\n');

// The lines between the VERSION PINS header and the rule that closes the block.
const pinBlock = (script) => script.split(/^# =+$/m)[2] ?? '';

// The only commands that change the cluster. Anything else that talks to it or
// installs software is a component ArgoCD should own.
const ALLOWED = [
  /^k3d cluster create /,
  /^k3d cluster list\b/,
  /^kubectl (?:-n \S+ )?(?:config|cluster-info|get)\b/,
  /^kubectl apply -f environments\/osaan-dev\/bootstrap\/(?:namespaces|argocd-secret)\.yaml$/,
  /^kubectl create -f environments\/osaan-staging\/namespace\/namespace\.yaml$/,
  /^kubectl (?:-n \S+ )?create secret (?:generic|docker-registry) \S+ .*--dry-run=client -o yaml$/,
  /^kubectl apply -f -$/,
  /^kubectl wait --for=create serviceaccount\/default -n \S+ --timeout=30s$/,
  /^kubectl patch serviceaccount default -n \S+ -p /,
  /^helm upgrade --install argocd argo-cd --repo https:\/\/argoproj\.github\.io\/argo-helm /,
  /^kubectl annotate --local -f \S+ \S+ -o jsonpath=/,
  /^kubectl apply -f argocd\/projects\/?$/,
  /^kubectl apply -f argocd\/app-of-apps\.yaml$/,
];
const TOOLS = /^(?:\w+=\S+\s+)*(k3d|kubectl|helm|kustomize|docker|keytool|sops|openssl|curl|wget|git|istioctl|argocd)\b/;

// Splits lines at pipes, `&&`, `;` and command substitutions.
function bootstrapProblems(script) {
  return commands(script)
    .replace(/\$\(|`/g, '; ')
    .split(/\n|\|\|?|&&|;/)
    .map((part) => part.replace(/\s+\d?>&?\S+/g, '').replace(/\s+/g, ' ').trim().replace(/^(?:(?:if|then|else|elif|do|while|until|!)\s+)+/, ''))
    .filter((part) => TOOLS.test(part) && !ALLOWED.some((rule) => rule.test(part)))
    .map((part) => `the script runs ${part.slice(0, 60)}`);
}

const BOOTSTRAP = `#!/usr/bin/env bash
k3d cluster create osaan --image rancher/k3s:v1.2.3-k3s1 --api-port 6550
kubectl apply -f environments/osaan-dev/bootstrap/namespaces.yaml
kubectl -n argocd create secret generic sops-age --from-file=keys.txt="\${AGE_KEY_FILE}" --dry-run=client -o yaml | kubectl apply -f -
helm upgrade --install argocd argo-cd --repo https://argoproj.github.io/argo-helm --version "\${V}" -n argocd -f /dev/stdin
kubectl apply -f argocd/projects/
kubectl apply -f argocd/app-of-apps.yaml
`;

test('a script that creates the cluster, installs ArgoCD, provides the inputs and applies the root application passes', () => {
  assert.deepEqual(bootstrapProblems(BOOTSTRAP), []);
});

test('installing anything else from the script is a problem', () => {
  for (const line of [
    'helm upgrade --install istiod istio/istiod -n istio-system',
    'helm repo add istio https://istio-release.storage.googleapis.com/charts',
    'kubectl apply -f "https://github.com/cert-manager/cert-manager/releases/download/v1/cert-manager.yaml"',
    'kubectl apply -k environments/osaan-dev/operators/keycloak',
    'kubectl -n keycloak apply -f https://example.org/kubernetes.yml',
    'kubectl -n cert-manager set resources deployment/cert-manager --requests=memory=40Mi',
    'kubectl -n argocd patch deployment argocd-repo-server --patch-file /dev/stdin <<EOF',
    'kubectl apply -f environments/osaan-dev/bootstrap/coredns-custom.yaml',
    'kubectl -n kube-system rollout restart deployment/coredns',
    'keytool -importcert -alias osaan-ca -keystore trust.jks',
    'docker run --rm httpd:2 htpasswd -nbB admin x',
    'sops decrypt environments/osaan-dev/secrets.enc.yaml | kubectl apply -f -',
    'curl -sSL https://example.org/cert-manager.yaml | kubectl apply -f -',
    'echo "$(helm upgrade --install istiod istio/istiod)"',
    'kubectl get pods && kubectl delete namespace argocd',
  ]) {
    assert.equal(bootstrapProblems(`${BOOTSTRAP}${line}\n`).length, 1, line);
  }
});

test('setup-cluster.sh installs only ArgoCD and applies the root application', () => {
  assert.deepEqual(bootstrapProblems(SCRIPT), []);
});

test('the k3s image is pinned in VERSION PINS and the cluster is created on it', () => {
  assert.match(pinBlock(SCRIPT), /^K3S_IMAGE="rancher\/k3s:v\d+\.\d+\.\d+-k3s\d+"\s+# https:\/\/github\.com\/k3s-io\/k3s\/releases$/m);
  assert.match(commands(SCRIPT), /^k3d cluster create .*--image "\$\{K3S_IMAGE\}"/m);
});

// Docker Desktop's VM has 20 GB. The node reports at most this much, leaving
// about 3 GiB for image builds and Testcontainers, which run outside it.
const NODE_MEMORY_CEILING_MIB = 16.5 * 1024;
const mib = (quantity) => {
  const match = String(quantity).match(/^(\d+(?:\.\d+)?)(m|g|Mi|Gi)$/);
  return match ? Number(match[1]) * (match[2].startsWith('g') || match[2] === 'Gi' ? 1024 : 1) : NaN;
};

function memoryProblems(script) {
  const create = commands(script).split('\n').find((line) => line.startsWith('k3d cluster create ')) ?? '';
  const problems = [];
  const cap = mib(create.match(/\s--servers-memory[\s=]+["']?([^\s"']+)/)?.[1]);
  if (!(cap <= NODE_MEMORY_CEILING_MIB)) problems.push('the node memory is not capped below Docker\'s');

  const kubelet = Object.fromEntries(
    [...create.matchAll(/--k3s-arg\s+'--kubelet-arg=([^=']+)=([^']*)@server:\*'/g)].map((m) => [m[1], m[2].split(',')]),
  );
  const hard = kubelet['eviction-hard'] ?? [];
  const available = hard.map((t) => t.match(/^memory\.available<(.+)$/)?.[1]).find(Boolean);
  // k3d 5.9.0 writes the node's fake meminfo in units of 1000 bytes, so the
  // kubelet counts 2.4% more than the container may use. The threshold has to
  // cover that and still leave 1 GiB before the kernel would kill something.
  if (!(mib(available) - cap * 0.024 >= 1024)) problems.push('the kubelet does not evict well before the memory limit');
  // Setting eviction-hard replaces the list, so k3s's disk thresholds must be repeated.
  for (const signal of ['imagefs.available', 'nodefs.available']) {
    if (!hard.some((t) => t.startsWith(`${signal}<`))) problems.push(`${signal} is no longer a threshold`);
  }
  // What k3s and containerd use is not any pod's request.
  if (!(kubelet['system-reserved'] ?? []).some((r) => mib(r.match(/^memory=(.+)$/)?.[1]) > 0)) {
    problems.push('no memory is reserved for k3s itself');
  }
  return problems;
}

test('a node that is uncapped, never evicts or reserves nothing is a problem', () => {
  const create = (flags) => `k3d cluster create osaan \\\n  ${flags.join(' \\\n  ')}\n`;
  const cap = '--servers-memory 16g';
  const hard = "--k3s-arg '--kubelet-arg=eviction-hard=memory.available<1536Mi,imagefs.available<5%,nodefs.available<5%@server:*'";
  const reserved = "--k3s-arg '--kubelet-arg=system-reserved=memory=2Gi@server:*'";
  assert.deepEqual(memoryProblems(create([cap, hard, reserved])), []);
  for (const [flags, problem] of [
    [[hard, reserved], /not capped/],
    [['--servers-memory 20g', hard, reserved], /not capped/],
    [[cap, reserved], /does not evict/],
    [[cap, hard.replace('memory.available<1536Mi,', ''), reserved], /does not evict/],
    [[cap, hard.replace('<1536Mi', '<1Gi'), reserved], /does not evict/],
    [[cap, hard.replace(',nodefs.available<5%', ''), reserved], /nodefs\.available is no longer/],
    [[cap, hard], /reserved for k3s/],
  ]) {
    assert.match(memoryProblems(create(flags)).join('; '), problem, flags.join(' '));
  }
});

test('setup-cluster.sh caps the node memory and sets kubelet eviction thresholds', () => {
  assert.deepEqual(memoryProblems(SCRIPT), []);
});

// Without a host address k3d binds every interface, serving the UIs to the Wi-Fi.
const unboundPorts = (script) =>
  [...(commands(script).split('\n').find((line) => line.startsWith('k3d cluster create ')) ?? '').matchAll(/\s(?:-p|--port|--api-port)[\s=]+["']?([^\s"']+)/g)]
    .map((m) => m[1])
    .filter((spec) => !spec.startsWith('127.0.0.1:'));

test('a published port without the 127.0.0.1 host address is a problem', () => {
  assert.deepEqual(unboundPorts("k3d cluster create osaan -p '127.0.0.1:9080:80@loadbalancer'"), []);
  assert.deepEqual(unboundPorts("k3d cluster create osaan -p '9080:80@loadbalancer' --port 443:443@loadbalancer --api-port 6550"), [
    '9080:80@loadbalancer',
    '443:443@loadbalancer',
    '6550',
  ]);
});

test('setup-cluster.sh publishes the load balancer and the API on 127.0.0.1 only', () => {
  const create = commands(SCRIPT).split('\n').find((line) => line.startsWith('k3d cluster create ')) ?? '';
  assert.match(create, /\s-p\s/, 'the script publishes no port at all');
  assert.match(create, /\s--api-port\s/, 'the script leaves the API port to k3d\'s default');
  assert.deepEqual(unboundPorts(SCRIPT), []);
});

function bootstrapKubectl() {
  const { readFileSync, writeFileSync } = require('node:fs');
  const stateFile = process.env.BOOTSTRAP_FIXTURE;
  const state = JSON.parse(readFileSync(stateFile, 'utf8'));
  const args = process.argv.slice(2);
  const namespaceIndex = args.indexOf('-n');
  const namespace = namespaceIndex === -1 ? null : args.splice(namespaceIndex, 2)[1];
  const account = state.namespaces[namespace];
  const flag = (name) => args.find((arg) => arg.startsWith(name + '='))?.slice(name.length + 1);
  const reply = (value) => process.stdout.write(value + '\n');
  const save = () => writeFileSync(stateFile, JSON.stringify(state));
  const [action, resource, name] = args;
  const createNamespaces = (file) => {
    for (const [, created] of readFileSync(file, 'utf8').matchAll(/^  name: ([\w-]+)$/gm)) {
      if (action === 'create' && state.namespaces[created]) throw new Error('Namespace already exists');
      state.namespaces[created] ??= { imagePullSecrets: [] };
    }
    save();
  };
  if (action === 'config' && resource === 'current-context') return reply('k3d-osaan-dev');
  if (action === 'cluster-info' || action === 'annotate' || resource === 'pods') return;
  if (action === 'get' && resource === 'namespace') {
    if (state.namespaces[name]) reply('namespace/' + name);
    else if (!args.includes('--ignore-not-found')) throw new Error('Namespace is missing: ' + name);
    return;
  }
  if (resource === '-f' && (name.endsWith('/namespaces.yaml') || name.endsWith('/namespace.yaml'))) {
    return createNamespaces(name);
  }
  if (action === 'apply') {
    const file = name;
    if (file === '-') {
      const input = JSON.parse(readFileSync(0, 'utf8'));
      if (input.username) {
        state.namespaces[input.namespace].credentials = input;
        save();
      }
    } else if (file === 'argocd/app-of-apps.yaml') {
      state.bootstrapped = true;
      save();
    }
    return;
  }
  if (action === 'create' && resource === 'secret' && name === 'generic') return reply('{}');
  if (!account) throw new Error('Namespace is missing: ' + namespace);
  if (action === 'create' && resource === 'secret' && name === 'docker-registry') {
    return reply(JSON.stringify({
      namespace,
      name: args[3],
      username: flag('--docker-username'),
      password: flag('--docker-password'),
    }));
  }
  if (action === 'wait' && args.includes('serviceaccount/default')) return;
  if (action === 'get' && resource === 'serviceaccount' && name === 'default') {
    return reply(['1', ...account.imagePullSecrets].join(' '));
  }
  if (action === 'patch' && resource === 'serviceaccount' && name === 'default') {
    const patch = JSON.parse(args[args.indexOf('-p') + 1]);
    account.imagePullSecrets = patch.imagePullSecrets.map((ref) => ref.name);
    return save();
  }
  throw new Error('Unexpected kubectl operation: ' + action + ' ' + resource);
}

function bootstrapCluster(namespaces, username = '', password = '') {
  const dir = mkdtempSync(join(tmpdir(), 'setup-cluster-'));
  const stateFile = join(dir, 'state.json');
  const ageKeyFile = join(dir, 'age-key.txt');
  try {
    writeFileSync(stateFile, JSON.stringify({ namespaces, bootstrapped: false }));
    writeFileSync(ageKeyFile, 'unused fixture key');
    writeFileSync(join(dir, 'kubectl'), '#!/usr/bin/env node\n(' + bootstrapKubectl + ')();\n', { mode: 0o755 });
    writeFileSync(join(dir, 'k3d'), '#!/bin/sh\necho osaan-dev\n', { mode: 0o755 });
    writeFileSync(join(dir, 'helm'), '#!/bin/sh\ncat >/dev/null\n', { mode: 0o755 });
    writeFileSync(join(dir, 'docker'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    const output = execFileSync('bash', ['setup-cluster.sh'], {
      cwd: new URL('..', import.meta.url),
      encoding: 'utf8',
      timeout: 30000,
      env: {
        ...process.env,
        PATH: [dir, process.env.PATH].join(delimiter),
        BOOTSTRAP_FIXTURE: stateFile,
        SOPS_AGE_KEY_FILE: ageKeyFile,
        DOCKERHUB_USERNAME: username,
        DOCKERHUB_TOKEN: password,
      },
    });
    if (password) assert.equal(output.includes(password), false, 'bootstrap keeps the registry token out of stdout');
    return JSON.parse(readFileSync(stateFile, 'utf8'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('bootstrap provisions pull credentials for a new staging namespace and rotates existing credentials', () => {
  const username = 'fixture-user';
  const created = bootstrapCluster({}, username, 'fixture-initial-token');
  assert.equal(created.bootstrapped, true);
  const staging = created.namespaces['osaan-staging'];
  assert.ok(staging, 'bootstrap has to create the staging namespace before the secret');
  assert.deepEqual(staging.credentials, {
    namespace: 'osaan-staging',
    name: 'dockerhub-credentials',
    username,
    password: 'fixture-initial-token',
  });
  assert.deepEqual(staging.imagePullSecrets, ['dockerhub-credentials']);

  staging.imagePullSecrets = ['other-registry'];
  const rotated = bootstrapCluster(created.namespaces, username, 'fixture-rotated-token');
  const refreshed = rotated.namespaces['osaan-staging'];
  assert.equal(rotated.bootstrapped, true);
  assert.equal(refreshed.credentials.password, 'fixture-rotated-token');
  assert.deepEqual(refreshed.imagePullSecrets.sort(), ['dockerhub-credentials', 'other-registry']);
});

test('bootstrap proceeds without configuring Docker Hub credentials when none were supplied', () => {
  const state = bootstrapCluster({});
  assert.equal(state.bootstrapped, true);
  for (const account of Object.values(state.namespaces)) {
    assert.equal(account.credentials, undefined);
    assert.deepEqual(account.imagePullSecrets, []);
  }
});
