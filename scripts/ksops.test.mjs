// ArgoCD's repo-server decrypts environments/osaan-dev/secrets with the one age
// key that setup-cluster.sh gives it. A file encrypted for any other recipient
// is committed without complaint and fails only when ArgoCD syncs it.
// check-secrets.mjs keeps the files encrypted and listed by the generator.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SECRETS = join(ROOT, 'environments/osaan-dev/secrets');
const encryptedFiles = readdirSync(SECRETS).filter((f) => /\.enc\.ya?ml$/.test(f));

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
