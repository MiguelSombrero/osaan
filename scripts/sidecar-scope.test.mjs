import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const MANIFEST = fileURLToPath(new URL('../environments/osaan-dev/platform/istio/osaan-dev-sidecar.yaml', import.meta.url));

test('the osaan-dev Sidecar imports local services and the required cross-namespace hosts', () => {
  // Helm parses the manifest offline without adding a YAML dependency.
  const decoder = mkdtempSync(join(tmpdir(), 'sidecar-scope-'));
  try {
    mkdirSync(join(decoder, 'templates'));
    writeFileSync(join(decoder, 'Chart.yaml'), 'apiVersion: v2\nname: decoder\nversion: 0.1.0\n');
    writeFileSync(join(decoder, 'templates/manifest.yaml'), '{{ .Values.manifest | fromYaml | mustToJson }}\n');
    const output = execFileSync('helm', ['template', 'decoder', decoder, '--set-file', `manifest=${MANIFEST}`], { encoding: 'utf8' });
    const { apiVersion, kind, metadata, spec } = JSON.parse(output.replace(/^---\r?\n# Source: [^\n]*\n/, ''));

    assert.equal(apiVersion, 'networking.istio.io/v1');
    assert.equal(kind, 'Sidecar');
    assert.equal(metadata.namespace, 'osaan-dev');
    assert.equal(spec.workloadSelector, undefined);
    assert.equal(spec.egress.length, 1);
    assert.deepEqual(spec.egress[0].hosts.toSorted(), [
      './*',
      'default/kubernetes.default.svc.cluster.local',
      'istio-system/istio-ingressgateway.istio-system.svc.cluster.local',
      'istio-system/istiod.istio-system.svc.cluster.local',
      'istio-system/jaeger.istio-system.svc.cluster.local',
      'keycloak/osaan-keycloak-service.keycloak.svc.cluster.local',
    ]);
  } finally {
    rmSync(decoder, { recursive: true, force: true });
  }
});
