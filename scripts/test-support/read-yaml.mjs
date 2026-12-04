import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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

// Every document of a (multi-document) Kubernetes YAML file, parsed.
export function readYamlDocuments(file) {
  const scratch = mkdtempSync(join(tmpdir(), 'manifest-documents-'));
  try {
    return readFileSync(file, 'utf8')
      .split(/^---[ \t]*$/m)
      .filter((text) => text.replace(/^[ \t]*#.*$/gm, '').trim() !== '')
      .map((text, i) => {
        const part = join(scratch, `${i}.yaml`);
        writeFileSync(part, text);
        return readYaml(part);
      });
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

// A YAML string, such as the Helm values embedded in an Application, parsed.
export function parseYaml(text) {
  const scratch = mkdtempSync(join(tmpdir(), 'manifest-text-'));
  try {
    const file = join(scratch, 'text.yaml');
    writeFileSync(file, text);
    return readYaml(file);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}
