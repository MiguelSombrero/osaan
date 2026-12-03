import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readYaml } from './test-support/read-yaml.mjs';

test('the dev PostgresCluster declares no backups', () => {
  const manifest = fileURLToPath(new URL('../environments/osaan-dev/platform/postgres/postgres.yaml', import.meta.url));
  const { kind, metadata, spec } = readYaml(manifest);
  assert.equal(kind, 'PostgresCluster');
  assert.equal(metadata.name, 'osaan-db');
  assert.equal(metadata.namespace, 'osaan-dev');
  assert.equal(Object.hasOwn(spec, 'backups'), false, 'spec.backups must be omitted');
});
