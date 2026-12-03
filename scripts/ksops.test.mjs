// ArgoCD decrypts the secrets in git: its repo-server runs KSOPS with the age
// key that setup-cluster.sh puts in the argocd namespace, and one Application
// applies environments/osaan-dev/secrets. Nothing decrypts them in the script.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readYaml, readYamlDocuments } from './test-support/read-yaml.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SCRIPT = readFileSync(join(ROOT, 'setup-cluster.sh'), 'utf8');
const SECRETS = join(ROOT, 'environments/osaan-dev/secrets');
const encryptedFiles = readdirSync(SECRETS).filter((f) => /\.enc\.ya?ml$/.test(f));

// What the shell runs: no comment lines, continued lines joined.
const commands = SCRIPT.replace(/\\\r?\n\s*/g, ' ')
  .split('\n')
  .filter((line) => !line.trim().startsWith('#'))
  .join('\n');

test('KSOPS is pinned in VERSION PINS with its releases page', () => {
  assert.match(SCRIPT.split(/^# =+$/m)[2] ?? '', /^KSOPS_VERSION="v\d+\.\d+\.\d+"\s+# https:\/\/github\.com\/viaduct-ai\/kustomize-sops\/releases$/m);
});

test('the script puts the age key in the argocd namespace and decrypts nothing itself', () => {
  assert.match(commands, /kubectl -n argocd create secret generic sops-age\s+--from-file=keys\.txt="\$\{AGE_KEY_FILE\}"/);
  assert.doesNotMatch(commands, /(^|[\s|;(])sops\s/m, 'the script no longer runs sops, and no longer needs it installed');
  assert.doesNotMatch(commands, /htpasswd|httpd/, 'the admin password hash comes from git');
  assert.doesNotMatch(commands, /argocd-initial-admin-secret/);
});

test('kustomize plugins are on, so the repo-server can run KSOPS', () => {
  assert.match(commands, /patch configmap argocd-cm\s.*kustomize\.buildOptions.*--enable-alpha-plugins --enable-exec/);
});

// The patch the script gives the repo-server, with the pin filled in.
function repoServerPatch() {
  const heredoc = SCRIPT.match(/patch deployment argocd-repo-server --patch-file \/dev\/stdin <<EOF\n([\s\S]*?)\nEOF\n/);
  assert.ok(heredoc, 'the script patches the argocd-repo-server deployment');
  const version = SCRIPT.match(/^KSOPS_VERSION="([^"]+)"/m)[1];
  const dir = mkdtempSync(join(tmpdir(), 'ksops-patch-'));
  try {
    const file = join(dir, 'patch.yaml');
    writeFileSync(file, heredoc[1].replaceAll('${KSOPS_VERSION}', version));
    return readYaml(file).spec.template.spec;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('the repo-server patch installs KSOPS at the pin and mounts the age key', () => {
  const pod = repoServerPatch();
  const version = SCRIPT.match(/^KSOPS_VERSION="([^"]+)"/m)[1];

  const [init] = pod.initContainers;
  assert.equal(init.image, `viaductoss/ksops:${version}`);
  assert.deepEqual(init.command.slice(0, 3), ['/usr/local/bin/ksops', 'install', '--with-kustomize']);
  const tools = init.volumeMounts.find((m) => m.mountPath === init.command[3]);
  assert.ok(tools, 'the init container installs into a mounted volume');

  const [repoServer] = pod.containers;
  assert.equal(repoServer.name, 'argocd-repo-server');
  for (const [path, subPath] of [['/usr/local/bin/ksops', 'ksops'], ['/usr/local/bin/kustomize', 'kustomize']]) {
    assert.ok(repoServer.volumeMounts.some((m) => m.mountPath === path && m.subPath === subPath && m.name === tools.name), path);
  }

  const key = repoServer.volumeMounts.find((m) => m.name === 'sops-age');
  assert.equal(key.readOnly, true);
  assert.equal(pod.volumes.find((v) => v.name === 'sops-age').secret.secretName, 'sops-age');
  assert.deepEqual(repoServer.env, [{ name: 'SOPS_AGE_KEY_FILE', value: `${key.mountPath}/keys.txt` }]);
});

test('one Application applies the secrets, from the platform project, with server-side apply', () => {
  const app = readYamlDocuments(join(ROOT, 'argocd/apps/secrets-app.yaml'))[0];
  assert.equal(app.spec.project, 'platform');
  assert.equal(app.spec.source.path, 'environments/osaan-dev/secrets');
  assert.deepEqual(app.spec.syncPolicy.automated, { prune: true, selfHeal: true });
  assert.ok(app.spec.syncPolicy.syncOptions.includes('ServerSideApply=true'), 'the decrypted values stay out of last-applied-configuration');
  assert.ok(Number(app.metadata.annotations['argocd.argoproj.io/sync-wave']) < 0, 'the secrets exist before the apps that read them');
});

test('the kustomization runs the generator, and the generator runs ksops', () => {
  const [kustomization] = readYamlDocuments(join(SECRETS, 'kustomization.yaml'));
  assert.deepEqual(kustomization.generators, ['ksops-generator.yaml']);
  const [generator] = readYamlDocuments(join(SECRETS, 'ksops-generator.yaml'));
  assert.equal(generator.apiVersion, 'viaduct.ai/v1');
  assert.equal(generator.kind, 'ksops');
  assert.match(generator.metadata.annotations['config.kubernetes.io/function'], /exec:\s+path: ksops/);
  assert.deepEqual([...generator.files].sort(), encryptedFiles.map((f) => `./${f}`).sort());
});

test('every encrypted file is for the age key that .sops.yaml names, and only that one', () => {
  const rule = readFileSync(join(ROOT, '.sops.yaml'), 'utf8');
  const recipient = rule.match(/^\s*age:\s*(age1\S+)\s*$/m)?.[1];
  assert.ok(recipient, '.sops.yaml names an age recipient');
  assert.ok(encryptedFiles.length > 0);
  for (const file of encryptedFiles) {
    const recipients = [...readFileSync(join(SECRETS, file), 'utf8').matchAll(/^\s*-?\s*recipient: (\S+)/gm)].map((m) => m[1]);
    assert.ok(recipients.length > 0, file);
    assert.deepEqual([...new Set(recipients)], [recipient], file);
  }
});

test('the encrypted secrets include ArgoCD\'s admin password as a bcrypt hash, not as plain text', () => {
  const text = readFileSync(join(SECRETS, 'argocd-secret.enc.yaml'), 'utf8');
  assert.match(text, /^\s+name: argocd-secret$/m);
  assert.match(text, /^\s+admin\.password: ENC\[/m);
  assert.match(text, /^\s+admin\.passwordMtime: ENC\[/m);
  assert.match(text, /argocd\.argoproj\.io\/sync-options: Prune=false,Delete=false/, 'removing the application keeps argocd-secret');
});
