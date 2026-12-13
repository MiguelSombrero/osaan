import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  criteriaEdited,
  failedRuns,
  isProductTaskPr,
  isStatusOnly,
  parseNumstat,
  prsFromGraphql,
  reworkedAfterMerge,
  splitWindow,
} from './process-metrics.mjs';

test('a PR with two failed Verify runs counts two', () => {
  const pr = { commits: [{ oid: 'a1' }, { oid: 'a2' }, { oid: 'a3' }] };
  const runs = [
    { headSha: 'a1', conclusion: 'failure' },
    { headSha: 'a2', conclusion: 'success' },
    { headSha: 'a3', conclusion: 'failure' },
    { headSha: 'a3', conclusion: 'cancelled' },
    { headSha: 'b1', conclusion: 'failure' },
  ];
  assert.equal(failedRuns(pr, runs), 2);
});

const task = (criteria) => `# Task 01: Thing

- **Status:** refined

## Acceptance criteria

${criteria}
`;

test('ticking a criterion is not an edit, rewording one is', () => {
  const refined = task('- [ ] `make verify` is green and the\n      script prints the baseline.\n- [ ] The PR is open.');
  const ticked = task('- [x] `make verify` is green and the\n      script prints the baseline.\n- [x] The PR is open.');
  const reworded = task('- [x] `make verify` is green and the\n      script prints every baseline.\n- [x] The PR is open.');
  assert.equal(criteriaEdited(refined, ticked), false);
  assert.equal(criteriaEdited(refined, reworded), true);
});

// What `git show --format= --unified=0` prints for a commit.
const STATUS_AND_TICKS = `diff --git a/docs/tasks/iteration-6.md b/docs/tasks/iteration-6.md
index 17a81d5..2a5aa3f 100644
--- a/docs/tasks/iteration-6.md
+++ b/docs/tasks/iteration-6.md
@@ -51 +51 @@ then starts from a codebase that behaves as its docs say.
-| [02](iteration-6/02-flyway.md) | Flyway migrations per service | in-progress |
+| [02](iteration-6/02-flyway.md) | Flyway migrations per service | done |
diff --git a/docs/tasks/iteration-6/02-flyway.md b/docs/tasks/iteration-6/02-flyway.md
index 4867f92..83d59e1 100644
--- a/docs/tasks/iteration-6/02-flyway.md
+++ b/docs/tasks/iteration-6/02-flyway.md
@@ -3 +3 @@
-- **Status:** in-progress
+- **Status:** done
@@ -81 +81 @@ indexes, and required ones lack \`NOT NULL\`:
-- [ ] Every service's ITs pass on the migrations
+- [x] Every service's ITs pass on the migrations
`;

test('a commit that only moves a task to done and ticks its criteria is not rework', () => {
  assert.equal(isStatusOnly(STATUS_AND_TICKS), true);
});

test('a status commit that also rewords a criterion or changes code is rework', () => {
  const reworded = STATUS_AND_TICKS.replace(
    "+- [x] Every service's ITs pass on the migrations",
    "+- [x] Every service's ITs pass on its migrations",
  );
  const withCode = `${STATUS_AND_TICKS}diff --git a/scripts/a.mjs b/scripts/a.mjs
index 1..2 100644
--- a/scripts/a.mjs
+++ b/scripts/a.mjs
@@ -1 +1 @@
-const a = 1;
+const a = 2;
`;
  assert.equal(isStatusOnly(reworded), false);
  assert.equal(isStatusOnly(withCode), false);
});

const pr = (number, mergedAt, files, extra = {}) => ({
  number,
  branch: `iteration-6/topic-${number}`,
  mergedAt,
  files: files.map((path) => ({ path, lines: 10 })),
  taskMoves: [],
  ...extra,
});

test('a later PR that changes the same source file within 14 days is rework, docs are not', () => {
  const prs = [
    pr(1, '2026-12-01T10:00:00Z', ['scripts/a.mjs', 'docs/tasks/iteration-6/01-a.md']),
    pr(2, '2026-12-01T11:00:00Z', ['README.md', 'docs/tasks/iteration-6/01-a.md']),
    pr(3, '2026-12-02T10:00:00Z', ['scripts/a.mjs', 'docs/tasks/iteration-6.md', 'README.md']),
    pr(4, '2026-12-03T10:00:00Z', ['ui/osaan-ui/package-lock.json']),
    pr(5, '2026-12-04T10:00:00Z', ['ui/osaan-ui/package-lock.json']),
    pr(6, '2026-12-10T10:00:00Z', ['charts/osaan-app/values.yaml']),
    pr(7, '2026-12-25T10:00:00Z', ['charts/osaan-app/values.yaml']),
  ];
  // 1 changed scripts/a.mjs again a day later in 3. 2 and 3 share only docs,
  // 4 and 5 only a lockfile, and 7 came more than 14 days after 6.
  assert.deepEqual([...reworkedAfterMerge(prs)], [1]);
});

test('numstat lines count, a binary file counts none', () => {
  assert.deepEqual(parseNumstat('3\t1\tscripts/a.mjs\n-\t-\tdocs/logo.png\n'), [
    { path: 'scripts/a.mjs', lines: 4 },
    { path: 'docs/logo.png', lines: 0 },
  ]);
});

const moved = (file, to = 'done') => [{ file, from: 'refined', to }];

test('a window holds exactly the next 10 product task PRs', () => {
  const day = (d, h = 0) => `2026-12-${String(d).padStart(2, '0')}T${String(h).padStart(2, '0')}:00:00Z`;
  const taskPr = (n, d, h) =>
    pr(n, day(d, h), ['a'], { branch: `iteration-7/topic-${n}`, taskMoves: moved(`docs/tasks/iteration-7/${n}-t.md`) });
  const prs = [
    taskPr(1, 1),
    taskPr(2, 2),
    // The betterment itself, merged on day 3.
    pr(3, day(3), ['a'], { branch: 'iteration-10/process-metrics', taskMoves: moved('docs/tasks/iteration-10/01-p.md') }),
    pr(4, day(4, 1), ['a'], { branch: 'iteration-8/refinement', taskMoves: moved('docs/tasks/iteration-8/01-x.md', 'refined') }),
    pr(5, day(4, 2), ['a'], { branch: 'claude/common-failures-cleanup' }),
    pr(6, day(4, 3), ['a'], { branch: 'iteration-7/close-out' }),
    pr(7, day(4, 4), ['a'], { branch: 'iteration-10/edit-time-checks', taskMoves: moved('docs/tasks/iteration-10/02-e.md') }),
    ...Array.from({ length: 11 }, (_, i) => taskPr(10 + i, 5 + i)),
  ];
  assert.equal(isProductTaskPr(prs[0]), true);
  const { baseline, window } = splitWindow(prs, day(3));
  assert.deepEqual(baseline.map((p) => p.number), [1, 2]);
  assert.deepEqual(window.map((p) => p.number), [10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
});

test('the mutation-testing window takes only task PRs that change Java or TypeScript', () => {
  const taskPr = (n, path) =>
    pr(n, `2026-12-${n}T00:00:00Z`, [path], {
      branch: `iteration-12/topic-${n}`,
      taskMoves: moved(`docs/tasks/iteration-12/${n}-t.md`),
    });
  const prs = [
    taskPr(10, 'scripts/a.mjs'),
    taskPr(11, 'microservices/employee-service/src/main/java/A.java'),
    taskPr(12, 'charts/osaan-app/values.yaml'),
    taskPr(13, 'ui/osaan-ui/src/app/page.tsx'),
    taskPr(14, 'ui/osaan-admin-ui/frontend/src/api/generated/skills/skills.ts'),
    taskPr(15, 'e2e/tests/profile.spec.ts'),
  ];
  const windowAfter = (betterment) =>
    splitWindow(prs, '2026-12-01T00:00:00Z', betterment).window.map((p) => p.number);
  assert.deepEqual(windowAfter('77169f13221bb5e2d0175e1d603f35bed606ef4e'), [11, 13, 15]);
  assert.deepEqual(windowAfter('d4361660'), [10, 11, 12, 13, 14, 15]);
});

test('review comments count people, not bots or replies', () => {
  const user = { __typename: 'User', login: 'po' };
  const bot = { __typename: 'Bot', login: 'github-advanced-security' };
  const [parsed] = prsFromGraphql([
    {
      number: 7,
      headRefName: 'iteration-6/flyway',
      createdAt: '2026-12-01T10:00:00Z',
      mergedAt: '2026-12-01T12:00:00Z',
      mergeCommit: { oid: 'm1' },
      commits: { nodes: [{ commit: { oid: 'c1', committedDate: '2026-12-01T11:00:00Z', parents: { totalCount: 2 } } }] },
      reviews: {
        nodes: [
          { state: 'COMMENTED', body: '', author: user },
          { state: 'CHANGES_REQUESTED', body: 'Merge these into V1.', author: user },
          { state: 'COMMENTED', body: 'CodeQL found a problem.', author: bot },
        ],
      },
      reviewThreads: {
        nodes: [
          { comments: { nodes: [{ author: user }] } },
          { comments: { nodes: [{ author: bot }] } },
        ],
      },
    },
  ]);
  assert.equal(parsed.reviewComments, 2);
  assert.equal(parsed.changesRequested, 1);
  assert.deepEqual(parsed.commits, [{ oid: 'c1', committedAt: '2026-12-01T11:00:00Z', merge: true }]);
});
