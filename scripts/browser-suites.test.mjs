import { test } from 'node:test';
import assert from 'node:assert/strict';
import { selectSuites } from './browser-suites.mjs';

const apps = (...files) => [...new Set(selectSuites(files).map((suite) => suite.app))];

test('a change runs the suites of the UIs that use it, and no other', () => {
  assert.deepEqual(apps('microservices/project-service/src/main/java/A.java'), ['osaan-ui']);
  assert.deepEqual(apps('ui/osaan-ui/src/a.ts'), ['osaan-ui']);
  assert.deepEqual(apps('ui/osaan-admin-ui/backend/src/index.js'), ['osaan-admin-ui']);
  for (const shared of [
    'microservices/skill-catalog-service/src/main/java/A.java',
    'microservices/osaan-core/pom.xml',
    'e2e/tests/support/a11y.ts',
    'docker-compose.yaml',
    'keycloak/realms/osaan-realm.json',
    'scripts/preview.mjs',
  ]) {
    assert.deepEqual(apps(shared), ['osaan-ui', 'osaan-admin-ui'], shared);
  }
});

test('documentation, deployed configuration and other scripts run no suite', () => {
  assert.deepEqual(apps('e2e/README.md', 'ui/osaan-ui/CLAUDE.md', 'environments/osaan-dev/values/osaan-ui.yaml', 'scripts/doctor.mjs'), []);
});

test('every shard of a suite runs once', () => {
  const shards = Object.groupBy(selectSuites(['docker-compose.yaml']), (suite) => suite.app);
  for (const [app, suites] of Object.entries(shards)) {
    assert.deepEqual(suites.map((suite) => suite.shard), suites.map((_, i) => `${i + 1}/${suites.length}`), app);
  }
});
