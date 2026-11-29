import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const APPS = fileURLToPath(new URL('../manifests/argocd-apps/istio-addons-app.yaml', import.meta.url));

test('Jaeger keeps 10,000 traces and is limited to 512 Mi of memory', () => {
  // Parse both YAML layers with Helm, offline and without adding a YAML package.
  const decoder = mkdtempSync(join(tmpdir(), 'jaeger-values-'));
  try {
    mkdirSync(join(decoder, 'templates'));
    writeFileSync(join(decoder, 'Chart.yaml'), 'apiVersion: v2\nname: decoder\nversion: 0.1.0\n');
    writeFileSync(join(decoder, 'templates/values.yaml'), String.raw`
{{- range regexSplit "(?m)^---$" .Values.apps -1 }}
  {{- $app := fromYaml . }}
  {{- if eq (dig "metadata" "name" "" $app) "istio-addon-jaeger" }}
    {{- $app.spec.source.helm.values | fromYaml | mustToJson }}
  {{- end }}
{{- end }}
`);
    const output = execFileSync('helm', ['template', 'decoder', decoder, '--set-file', `apps=${APPS}`], { encoding: 'utf8' });
    assert.ok(output.trim(), 'the Jaeger application must be declared');
    const values = JSON.parse(output.replace(/^---\r?\n# Source: [^\n]*\n/, ''));

    const cap = '--set=extensions.jaeger_storage.backends.some_storage.memory.max_traces=';
    assert.deepEqual(values.jaeger?.args?.filter((arg) => arg.startsWith(cap)), [`${cap}10000`]);
    assert.equal(values.jaeger?.resources?.limits?.memory, '512Mi');
  } finally {
    rmSync(decoder, { recursive: true, force: true });
  }
});
