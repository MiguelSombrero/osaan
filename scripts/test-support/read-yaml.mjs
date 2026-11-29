import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export function readYaml(file) {
  // Let Helm parse Kubernetes YAML offline.
  const decoder = mkdtempSync(join(tmpdir(), 'manifest-test-'));
  try {
    mkdirSync(join(decoder, 'templates'));
    writeFileSync(join(decoder, 'Chart.yaml'), 'apiVersion: v2\nname: decoder\nversion: 0.1.0\n');
    writeFileSync(join(decoder, 'templates/manifest.yaml'), '{{ .Values.manifest | fromYaml | mustToJson }}\n');
    const output = execFileSync('helm', ['template', 'decoder', decoder, '--set-file', `manifest=${file}`], { encoding: 'utf8' });
    return JSON.parse(output.replace(/^---\r?\n# Source: [^\n]*\n/, ''));
  } finally {
    rmSync(decoder, { recursive: true, force: true });
  }
}
