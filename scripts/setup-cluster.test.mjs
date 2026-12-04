// setup-cluster.sh only bootstraps: it creates the cluster, installs ArgoCD with
// its Helm chart, provides the inputs that stay out of git (the age key and the
// Docker Hub pull credentials) and applies the root application. ArgoCD
// installs everything else, one Application per component.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
  // The cluster, on a pinned k3s image.
  /^k3d cluster create /,
  // Reads: whether the cluster exists, which context kubectl uses.
  /^k3d cluster list\b/,
  /^kubectl (?:-n \S+ )?(?:config|cluster-info|get)\b/,
  // The namespaces that take a bootstrap input: the age key, the pull credentials.
  /^kubectl apply -f environments\/osaan-dev\/bootstrap\/(?:namespaces|argocd-secret)\.yaml$/,
  // The inputs: a Secret from a client-side dry run, applied from the pipe, and
  // the default service account's pull secret.
  /^kubectl (?:-n \S+ )?create secret (?:generic|docker-registry) \S+ .*--dry-run=client -o yaml$/,
  /^kubectl apply -f -$/,
  /^kubectl patch serviceaccount default -n \S+ -p /,
  // ArgoCD: the chart, at the version and with the values its own Application declares.
  /^helm upgrade --install argocd argo-cd --repo https:\/\/argoproj\.github\.io\/argo-helm /,
  // Reads that version and those values from the Application, offline.
  /^kubectl annotate --local -f \S+ \S+ -o jsonpath=/,
  // The projects, then the root application.
  /^kubectl apply -f argocd\/projects\/?$/,
  /^kubectl apply -f argocd\/app-of-apps\.yaml$/,
];
const TOOLS = /^(?:\w+=\S+\s+)*(k3d|kubectl|helm|kustomize|docker|keytool|sops|openssl|curl|wget|git|istioctl|argocd)\b/;

// Each simple command that starts a tool the script has no business running:
// a line is split at pipes, `&&`, `;` and command substitutions.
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
  const run = commands(SCRIPT);
  assert.equal(run.match(/\bhelm (?:install|upgrade|repo|template|pull)\b/g)?.length, 1, 'one helm command: the ArgoCD chart');
  assert.match(run, /^kubectl apply -f argocd\/app-of-apps\.yaml$/m);
  assert.doesNotMatch(run, /keytool|httpd|htpasswd|operator-sdk|\bolm\b|operatorhub\.io/i);
});

test('the empty argocd-secret exists before ArgoCD is installed: the server crashes without it', () => {
  const run = commands(SCRIPT);
  const secretAt = run.search(/^kubectl apply -f environments\/osaan-dev\/bootstrap\/argocd-secret\.yaml$/m);
  const helmAt = run.search(/\bhelm upgrade --install argocd\b/);
  assert.ok(secretAt >= 0 && secretAt < helmAt);
});

test('the script no longer needs keytool or the other tools of the platform install', () => {
  const needed = commands(SCRIPT).match(/for cmd in ([^;]+); do/)?.[1].split(/\s+/);
  assert.deepEqual(needed, ['kubectl', 'helm', 'docker']);
});

test('the k3s image is pinned in VERSION PINS and the cluster is created on it', () => {
  assert.match(pinBlock(SCRIPT), /^K3S_IMAGE="rancher\/k3s:v\d+\.\d+\.\d+-k3s\d+"\s+# https:\/\/github\.com\/k3s-io\/k3s\/releases$/m);
  assert.match(commands(SCRIPT), /^k3d cluster create .*--image "\$\{K3S_IMAGE\}"/m);
  assert.doesNotMatch(pinBlock(SCRIPT), /_VERSION=/, 'component versions live in their Applications');
});

// k3d starts one server and no agents unless the command says otherwise.
function nodeProblems(script) {
  const create = commands(script).split('\n').filter((line) => line.startsWith('k3d cluster create '));
  if (create.length !== 1) return [`expected one k3d cluster create, found ${create.length}`];
  const problems = [];
  const count = (long, short) =>
    // A short flag may carry its value attached: -a2.
    [...create[0].matchAll(new RegExp(`\\s(?:${long}(?:\\s+|=)|${short}(?:\\s*|=))["']?([^\\s"'=]+)`, 'g'))].map((m) => m[1]);
  if (count('--agents', '-a').some((n) => n !== '0')) problems.push('the cluster has agent nodes');
  if (count('--servers', '-s').some((n) => n !== '1')) problems.push('the cluster has more than one server');
  if (/\s(?:--config|-c)[\s=]/.test(create[0])) problems.push('a config file could add nodes');
  return problems;
}

test('a k3d cluster with agents or several servers is a problem', () => {
  const create = (flags) => `k3d cluster create osaan \\\n  --api-port 6550 \\\n  ${flags}\n`;
  assert.deepEqual(nodeProblems(create('--agents 0')), []);
  assert.deepEqual(nodeProblems(create('--k3s-arg "--disable=traefik@server:*"')), []);
  for (const flags of ['--agents 2', '--agents=1', '-a 2', '-a2', '--agents "${AGENTS}"', '--servers 3', '-s 3', '--config k3d.yaml']) {
    assert.equal(nodeProblems(create(flags)).length, 1, flags);
  }
  assert.match(nodeProblems('echo no cluster\n')[0], /found 0/);
});

test('setup-cluster.sh creates a one-node cluster without agents', () => {
  assert.deepEqual(nodeProblems(SCRIPT), []);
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

test('setup-cluster.sh asks for and creates Docker Hub pull credentials, no GitHub ones', () => {
  const run = commands(SCRIPT);
  assert.doesNotMatch(run, /GITHUB_(USERNAME|TOKEN)/);
  assert.match(run, /kubectl create secret docker-registry dockerhub-credentials /);
  assert.match(run, /\$\{DOCKERHUB_TOKEN\}/);
});
