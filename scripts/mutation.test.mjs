import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, matchesGlob } from 'node:path';
import { test } from 'node:test';
import { launchStryker } from './mutation.mjs';

// In place of Stryker: records the arguments that reached it.
const RECORDER = `#!/usr/bin/env node
require('node:fs').writeFileSync('args.json', JSON.stringify(process.argv.slice(2)));
`;

// Stryker reads `--mutate` entries as globs, as matchesGlob does. One changed route at
// a time: a shell between us and Stryker would expand such a pattern back into the path.
test('Stryker receives a pattern that matches a changed bracketed route', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'mutation-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const write = (path, content) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  };
  write('node_modules/.bin/stryker', RECORDER);
  chmodSync(join(dir, 'node_modules/.bin/stryker'), 0o755);

  for (const route of ['src/app/subscriptions/[id]/route.ts', 'src/app/auth/[...all]/route.ts', 'src/app/[[...slug]]/page.tsx']) {
    write(route, '');

    assert.ok(launchStryker(dir, [route]), route);

    const pattern = JSON.parse(readFileSync(join(dir, 'args.json'), 'utf8')).at(-1);
    assert.ok(matchesGlob(route, pattern), `${route} is not matched by ${pattern}`);
  }
});
