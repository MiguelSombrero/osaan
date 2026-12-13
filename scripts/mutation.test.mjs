import assert from 'node:assert/strict';
import { matchesGlob } from 'node:path';
import { test } from 'node:test';
import { literalGlob } from './mutation.mjs';

// Stryker reads every `--mutate` entry as a minimatch glob, as matchesGlob does.
test('a file under a bracketed Next.js route is matched by its pattern, and no other file is', () => {
  const byId = 'src/app/api/subscriptions/[id]/route.ts';

  for (const file of [byId, 'src/app/api/auth/[...all]/route.ts', 'src/app/[[...slug]]/page.tsx']) {
    assert.ok(matchesGlob(file, literalGlob(file)), file);
  }
  assert.ok(!matchesGlob('src/app/api/subscriptions/i/route.ts', literalGlob(byId)));
});
