// What iteration 1 task 17 chose: the one dev Keycloak keeps its caches local
// and gets the memory it was measured to use. The heap has to fit under the
// limit with the JVM's other memory, about 400 Mi, so change them together.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const MANIFEST = fileURLToPath(new URL('../manifests/platform/keycloak/keycloak.yaml', import.meta.url));
const MEMORY = { request: '640Mi', limit: '1Gi' };
const HEAP = '-Xms64m -Xmx384m';

function keycloak() {
  // Let Helm parse the YAML offline, without a cluster or a YAML package.
  const decoder = mkdtempSync(join(tmpdir(), 'keycloak-size-'));
  try {
    mkdirSync(join(decoder, 'templates'));
    writeFileSync(join(decoder, 'Chart.yaml'), 'apiVersion: v2\nname: decoder\nversion: 0.1.0\n');
    writeFileSync(join(decoder, 'templates/manifest.yaml'), '{{ .Values.manifest | fromYaml | mustToJson }}\n');
    const json = execFileSync('helm', ['template', 'decoder', decoder, '--set-file', `manifest=${MANIFEST}`], { encoding: 'utf8' });
    const resource = JSON.parse(json.replace(/^---\r?\n# Source: [^\n]*\n/, ''));
    assert.equal(resource.kind, 'Keycloak');
    return resource.spec;
  } finally {
    rmSync(decoder, { recursive: true, force: true });
  }
}

const valueOf = (entries, name) => (entries ?? []).find((entry) => entry.name === name)?.value;

test('the one Keycloak instance keeps its caches local', () => {
  const spec = keycloak();
  // A local cache is not shared, so a second instance would need `ispn` again.
  assert.equal(spec.instances, 1);
  assert.equal(valueOf(spec.additionalOptions, 'cache'), 'local');
});

test(`Keycloak requests ${MEMORY.request} and is limited to ${MEMORY.limit} of memory`, () => {
  const { resources } = keycloak();
  assert.equal(resources?.requests?.memory, MEMORY.request);
  assert.equal(resources?.limits?.memory, MEMORY.limit);
});

test(`Keycloak's heap is ${HEAP}`, () => {
  // Replaces kc.sh's default, which takes up to 70% of the limit.
  assert.equal(valueOf(keycloak().env, 'JAVA_OPTS_KC_HEAP'), HEAP);
});
