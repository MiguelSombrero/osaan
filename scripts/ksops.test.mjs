// A file encrypted for another recipient fails only when ArgoCD syncs it.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DIRECTORIES = ['osaan-dev', 'osaan-staging'].flatMap((environment) =>
  ['secrets', 'keycloak-realm'].map((d) => join(ROOT, 'environments', environment, d)));
const encryptedFiles = DIRECTORIES.flatMap((dir) =>
  readdirSync(dir).filter((f) => /\.enc\.ya?ml$/.test(f)).map((f) => join(dir, f)),
);

test('every encrypted file is for the age key that .sops.yaml names, and only that one', () => {
  const rule = readFileSync(join(ROOT, '.sops.yaml'), 'utf8');
  const recipient = rule.match(/^\s*age:\s*(age1\S+)\s*$/m)?.[1];
  assert.ok(recipient, '.sops.yaml names an age recipient');
  assert.ok(encryptedFiles.length > 0);
  for (const file of encryptedFiles) {
    const recipients = [...readFileSync(file, 'utf8').matchAll(/^\s*-?\s*recipient: (\S+)/gm)].map((m) => m[1]);
    assert.ok(recipients.length > 0, file);
    assert.deepEqual([...new Set(recipients)], [recipient], file);
  }
});
