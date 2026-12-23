import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkTasks, tasksLeftInProgress, tasksSetToDone, verifierTableErrors, VERIFIER_SECTION } from './check-tasks.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');

function taskFile({
  id = '01',
  title = 'Do the thing',
  status = 'refined',
  kind,
  covers = 'DW-1',
  sections,
  openQuestions = '**None.**',
  criteria = '- [ ] `npm test` covers the thing',
} = {}) {
  const body = sections ?? [
    ['Why', 'Because.'],
    ['Scope', 'The thing.'],
    ['Constraints', '**None.**'],
    ['Open questions', openQuestions],
    ['Acceptance criteria', criteria],
  ];
  const meta = [
    `- **Status:** ${status}`,
    kind === undefined ? null : `- **Kind:** ${kind}`,
    '- **Iteration:** [0](../iteration-0.md)',
    covers === null ? null : `- **Covers:** ${covers}`,
  ].filter(Boolean);
  return [
    `# Task ${id}: ${title}`,
    '',
    ...meta,
    '',
    ...body.flatMap(([heading, text]) => [`## ${heading}`, '', text, '']),
  ].join('\n');
}

function iterationFile(rows, doneWhen = ['- **DW-1:** something runs']) {
  return [
    '# Iteration 0 — Test',
    '',
    'Goal: test.',
    '',
    '## Done when',
    '',
    ...doneWhen,
    '',
    '## Tasks',
    '',
    '| ID | Task | Status |',
    '|---|---|---|',
    ...rows.map(
      ([id, slug, title, status]) => `| [${id}](iteration-0/${id}-${slug}.md) | ${title} | ${status} |`,
    ),
    '',
  ].join('\n');
}

function fixture({ iteration, tasks }) {
  const dir = mkdtempSync(join(tmpdir(), 'check-tasks-'));
  writeFileSync(join(dir, 'iteration-0.md'), iteration);
  mkdirSync(join(dir, 'iteration-0'));
  for (const [name, text] of Object.entries(tasks)) {
    writeFileSync(join(dir, 'iteration-0', name), text);
  }
  return dir;
}

function run(spec) {
  const dir = fixture(spec);
  try {
    return checkTasks(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const validRow = ['01', 'thing', 'Do the thing', 'refined'];

test('a valid iteration has no errors', () => {
  assert.deepEqual(
    run({ iteration: iterationFile([validRow]), tasks: { '01-thing.md': taskFile() } }),
    [],
  );
});

test('a missing section is an error', () => {
  const sections = [
    ['Why', 'Because.'],
    ['Scope', 'The thing.'],
    ['Open questions', '**None.**'],
    ['Acceptance criteria', '- [ ] `npm test` passes'],
  ];
  const errors = run({
    iteration: iterationFile([validRow]),
    tasks: { '01-thing.md': taskFile({ sections }) },
  });
  assert.match(errors.join('\n'), /missing section "Constraints"/);
});

test('sections out of order are an error', () => {
  const sections = [
    ['Scope', 'The thing.'],
    ['Why', 'Because.'],
    ['Constraints', '**None.**'],
    ['Open questions', '**None.**'],
    ['Acceptance criteria', '- [ ] `npm test` passes'],
  ];
  const errors = run({
    iteration: iterationFile([validRow]),
    tasks: { '01-thing.md': taskFile({ sections }) },
  });
  assert.match(errors.join('\n'), /sections out of order/);
});

test('an unknown section is an error', () => {
  const sections = [
    ['Why', 'Because.'],
    ['Scope', 'The thing.'],
    ['Design', 'A long design.'],
    ['Constraints', '**None.**'],
    ['Open questions', '**None.**'],
    ['Acceptance criteria', '- [ ] `npm test` passes'],
  ];
  const errors = run({
    iteration: iterationFile([validRow]),
    tasks: { '01-thing.md': taskFile({ sections }) },
  });
  assert.match(errors.join('\n'), /unknown section "Design"/);
});

test('a refined task with open questions is an error', () => {
  const errors = run({
    iteration: iterationFile([validRow]),
    tasks: { '01-thing.md': taskFile({ openQuestions: '- Which colour?' }) },
  });
  assert.match(errors.join('\n'), /open questions must be "\*\*None\.\*\*"/);
});

test('a needs-refinement task may have open questions', () => {
  const errors = run({
    iteration: iterationFile([['01', 'thing', 'Do the thing', 'needs-refinement']]),
    tasks: {
      '01-thing.md': taskFile({ status: 'needs-refinement', openQuestions: '- Which colour?' }),
    },
  });
  assert.deepEqual(errors, []);
});

test('an invalid status is an error', () => {
  const errors = run({
    iteration: iterationFile([['01', 'thing', 'Do the thing', 'ready']]),
    tasks: { '01-thing.md': taskFile({ status: 'ready' }) },
  });
  assert.match(errors.join('\n'), /invalid status "ready"/);
});

test('a refined task without an automated-test criterion is an error', () => {
  const errors = run({
    iteration: iterationFile([validRow]),
    tasks: { '01-thing.md': taskFile({ criteria: '- [ ] It looks nice in a browser' }) },
  });
  assert.match(errors.join('\n'), /no acceptance criterion names an automated test/);
});

test('a criterion that only mentions testing by hand is not automated', () => {
  const errors = run({
    iteration: iterationFile([validRow]),
    tasks: { '01-thing.md': taskFile({ criteria: '- [ ] Tested manually in a browser' }) },
  });
  assert.match(errors.join('\n'), /no acceptance criterion names an automated test/);
});

test('a "## " line inside a code fence is not a section', () => {
  const scope = ['An example:', '', '```markdown', '## Done when', '```'].join('\n');
  const sections = [
    ['Why', 'Because.'],
    ['Scope', scope],
    ['Constraints', '**None.**'],
    ['Open questions', '**None.**'],
    ['Acceptance criteria', '- [ ] `npm test` passes'],
  ];
  const errors = run({
    iteration: iterationFile([validRow]),
    tasks: { '01-thing.md': taskFile({ sections }) },
  });
  assert.deepEqual(errors, []);
});

test('a task file name without a number prefix is an error', () => {
  const errors = run({
    iteration: iterationFile([['01', 'thing', 'Do the thing', 'refined']]),
    tasks: { '01-thing.md': taskFile(), 'notes.md': taskFile({ id: '02' }) },
  });
  assert.match(errors.join('\n'), /notes\.md: file name must start with the task number/);
});

test('a done task with an unticked criterion is an error', () => {
  const errors = run({
    iteration: iterationFile([['01', 'thing', 'Do the thing', 'done']]),
    tasks: { '01-thing.md': taskFile({ status: 'done' }) },
  });
  assert.match(errors.join('\n'), /done but has unticked acceptance criteria/);
});

test('a row without a file and a file without a row are errors', () => {
  const errors = run({
    iteration: iterationFile([['02', 'other', 'Other', 'refined']]),
    tasks: { '01-thing.md': taskFile() },
  });
  const text = errors.join('\n');
  assert.match(text, /row 02 links to a missing file/);
  assert.match(text, /01-thing\.md has no row/);
});

test('a row whose title or status differs from the file is an error', () => {
  const errors = run({
    iteration: iterationFile([['01', 'thing', 'Old title', 'needs-refinement']]),
    tasks: { '01-thing.md': taskFile() },
  });
  const text = errors.join('\n');
  assert.match(text, /title "Old title" differs from the file's "Do the thing"/);
  assert.match(text, /status "needs-refinement" differs from the file's "refined"/);
});

test('a heading number that differs from the file name is an error', () => {
  const errors = run({
    iteration: iterationFile([validRow]),
    tasks: { '01-thing.md': taskFile({ id: '07' }) },
  });
  assert.match(errors.join('\n'), /heading says task 07/);
});

test('covering an unknown Done when id is an error', () => {
  const errors = run({
    iteration: iterationFile([validRow]),
    tasks: { '01-thing.md': taskFile({ covers: 'DW-1, DW-9' }) },
  });
  assert.match(errors.join('\n'), /covers unknown DW-9/);
});

test('a Done when id no live task covers is an error', () => {
  const errors = run({
    iteration: iterationFile([validRow], ['- **DW-1:** a', '- **DW-2:** b']),
    tasks: { '01-thing.md': taskFile() },
  });
  assert.match(errors.join('\n'), /DW-2 is covered by no live task/);
});

test('a missing Covers line is an error when the iteration has Done when ids', () => {
  const errors = run({
    iteration: iterationFile([validRow]),
    tasks: { '01-thing.md': taskFile({ covers: null }) },
  });
  assert.match(errors.join('\n'), /missing "Covers"/);
});

const TEST_CRITERION = '- [ ] `npm test` covers the thing';
const TICKED_TEST_CRITERION = '- [x] `npm test` covers the thing';

function designTask({ status = 'refined', choice }) {
  const test = status === 'done' ? TICKED_TEST_CRITERION : TEST_CRITERION;
  return run({
    iteration: iterationFile([['01', 'thing', 'Do the thing', status]]),
    tasks: {
      '01-thing.md': taskFile({ status, kind: 'design', criteria: [choice, test].filter(Boolean).join('\n') }),
    },
  }).join('\n');
}

test('a design task without the choice criterion is an error', () => {
  assert.match(designTask({ choice: null }), /design task without the criterion "The PO chose a direction, quoted here"/);
});

test('a refined design task may have the choice unticked', () => {
  assert.equal(designTask({ choice: '- [ ] The PO chose a direction, quoted here.' }), '');
});

test('a done design task with the choice unticked is an error', () => {
  assert.match(
    designTask({ status: 'done', choice: '- [ ] The PO chose a direction, quoted here: "B"' }),
    /done, but the PO's choice is not ticked and quoted/,
  );
});

test('a done design task with a ticked choice and no quote is an error', () => {
  for (const choice of ['- [x] The PO chose a direction, quoted here.', '- [x] The PO chose a direction, quoted here: ""']) {
    assert.match(designTask({ status: 'done', choice }), /done, but the PO's choice is not ticked and quoted/);
  }
});

test('a done design task with a ticked, quoted choice passes, wrapped lines included', () => {
  const choice = '- [x] The PO chose a direction,\n      quoted here. PO, 2026-12-12: "B, with the\n      tabs on the side".';
  assert.equal(designTask({ status: 'done', choice }), '');
});

test('a quote in another criterion does not count as the choice', () => {
  const choice = '- [x] The PO chose a direction, quoted here.\n- [x] The heading reads "Home".';
  assert.match(designTask({ status: 'done', choice }), /the PO's choice is not ticked and quoted/);
});

test('an unknown Kind is an error, so a misspelt one cannot skip the choice', () => {
  const errors = run({
    iteration: iterationFile([validRow]),
    tasks: { '01-thing.md': taskFile({ kind: 'desing' }) },
  });
  assert.match(errors.join('\n'), /invalid kind "desing"/);
});

function leftInProgress(statuses) {
  const root = mkdtempSync(join(tmpdir(), 'check-tasks-pr-'));
  const dir = join(root, 'docs', 'tasks', 'iteration-0');
  mkdirSync(dir, { recursive: true });
  const changed = ['README.md', 'docs/tasks/iteration-0/09-deleted.md'];
  statuses.forEach((status, i) => {
    const name = `0${i + 1}-thing.md`;
    writeFileSync(join(dir, name), taskFile({ id: `0${i + 1}`, status }));
    changed.push(`docs/tasks/iteration-0/${name}`);
  });
  // An in-progress task the diff leaves alone is another branch's business.
  writeFileSync(join(dir, '08-untouched.md'), taskFile({ id: '08', status: 'in-progress' }));
  try {
    return tasksLeftInProgress(root, changed);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test('a pull request that leaves a task in-progress fails', () => {
  assert.deepEqual(leftInProgress(['done', 'in-progress']), [
    'docs/tasks/iteration-0/02-thing.md: still in-progress; open the pull request when the task is done',
  ]);
});

test('a pull request that leaves its tasks done, refined or needs-refinement passes', () => {
  assert.deepEqual(leftInProgress(['done', 'refined', 'needs-refinement']), []);
});

// The verifier's table, in the PR body: one verdict row per acceptance criterion.
const verdictTable = (rows) => [
  '| # | Criterion (first words) | Verdict | Evidence |',
  '|---|---|---|---|',
  ...Array.from({ length: rows }, (_, i) => `| ${i + 1} | criterion ${i + 1} | PASS | \`npm test\` passed |`),
].join('\n');

const prBody = (verifierSection) => [
  '## Summary', '', '- Did the thing.', '',
  ...(verifierSection === null ? [] : [verifierSection, '']),
  '## Verification', '', '- `make verify`: green', '',
].join('\n');

const two = [{ file: 'docs/tasks/iteration-0/01-thing.md', criteria: 2 }];

test('a body with the verifier section and one row per criterion passes', () => {
  assert.deepEqual(verifierTableErrors(two, prBody(`## ${VERIFIER_SECTION}\n\n${verdictTable(2)}`)), []);
});

test('FAIL and UNVERIFIABLE are verdicts too, bold or not, and the body may use CRLF', () => {
  const table = [
    '| # | Criterion | Verdict | Evidence |', '|---|---|---|---|',
    '| 1 | a | **FAIL** | fixed in abc1234 |', '| 2 | b | UNVERIFIABLE | needs the cluster |',
  ].join('\n');
  const body = prBody(`## ${VERIFIER_SECTION}\n\n${table}`).replaceAll('\n', '\r\n');
  assert.deepEqual(verifierTableErrors(two, body), []);
});

test('a verdict cell may carry the outcome after the verdict, but not a word that only starts like one', () => {
  const body = (first, second) => prBody(`## ${VERIFIER_SECTION}\n\n| 1 | a | ${first} | x |\n| 2 | b | ${second} | y |`);
  assert.deepEqual(verifierTableErrors(two, body('FAIL, then fixed', 'UNVERIFIABLE (needs the cluster)')), []);
  assert.deepEqual(verifierTableErrors(two, body('**FAIL**, fixed', '**FAIL, disputed**')), []);
  assert.equal(verifierTableErrors(two, body('PASS', 'PASSING')).length, 1);
});

test('a body without the section fails, and the message names the section and the task', () => {
  const [error, ...rest] = verifierTableErrors(two, prBody(null));
  assert.equal(rest.length, 0);
  assert.match(error, /01-thing\.md/);
  assert.match(error, new RegExp(`## ${VERIFIER_SECTION}`));
});

test('an empty body fails', () => {
  assert.equal(verifierTableErrors(two, '').length, 1);
  assert.equal(verifierTableErrors(two, null).length, 1);
});

test('a body with fewer verdict rows than criteria fails', () => {
  const errors = verifierTableErrors(two, prBody(`## ${VERIFIER_SECTION}\n\n${verdictTable(1)}`));
  assert.equal(errors.length, 1);
  assert.match(errors[0], /1 of 2/);
});

test('the header row, a placeholder in an HTML comment and a verdict word in other text are not rows', () => {
  const section = [
    `## ${VERIFIER_SECTION}`, '',
    '<!-- | 1 | first words | PASS | the file and line | -->', '',
    'Everything should PASS or FAIL or be UNVERIFIABLE.', '',
    '| # | Criterion | Verdict | Evidence |', '|---|---|---|---|',
    '| 1 | a | see PASS above | evidence |',
  ].join('\n');
  assert.equal(verifierTableErrors(two, prBody(section)).length, 1);
});

test('rows between two comments count, and rows after an unterminated comment, which GitHub hides, do not', () => {
  const rows = '| 1 | a | PASS | x |\n| 2 | b | PASS | y |';
  const between = `## ${VERIFIER_SECTION}\n\n<!-- one -->\n${rows}\n<!-- two -->`;
  assert.deepEqual(verifierTableErrors(two, prBody(between)), []);
  const unterminated = `## ${VERIFIER_SECTION}\n\n| 1 | a | PASS | x |\n<!-- never closed\n| 2 | b | PASS | y |`;
  assert.equal(verifierTableErrors(two, prBody(unterminated)).length, 1);
});

test('a table in another section does not count', () => {
  const body = `${prBody(null)}\n## Notes\n\n${verdictTable(2)}\n`;
  assert.equal(verifierTableErrors(two, body).length, 1);
});

test('several tasks set to done need a row for every criterion of all of them', () => {
  const tasks = [...two, { file: 'docs/tasks/iteration-0/02-other.md', criteria: 3 }];
  assert.equal(verifierTableErrors(tasks, prBody(`## ${VERIFIER_SECTION}\n\n${verdictTable(4)}`)).length, 1);
  assert.deepEqual(verifierTableErrors(tasks, prBody(`## ${VERIFIER_SECTION}\n\n${verdictTable(5)}`)), []);
});

test('no task set to done asks for nothing, whatever the body says', () => {
  assert.deepEqual(verifierTableErrors([], ''), []);
});

// What a pull request does to a task file: the base's text, then the head's.
function setToDone(before, after, extraFiles = []) {
  const root = mkdtempSync(join(tmpdir(), 'check-tasks-'));
  const dir = join(root, 'docs', 'tasks', 'iteration-0');
  mkdirSync(dir, { recursive: true });
  const file = 'docs/tasks/iteration-0/01-thing.md';
  writeFileSync(join(root, file), after);
  try {
    return tasksSetToDone(root, [file, ...extraFiles], () => before);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

const criteria3 = '- [x] `npm test` covers a\n- [x] b\n- [x] c';

test('a task that goes from in-progress, or is added, as done is counted with its criteria', () => {
  const done = taskFile({ status: 'done', criteria: criteria3 });
  assert.deepEqual(setToDone(taskFile({ status: 'in-progress', criteria: criteria3 }), done), [{ file: 'docs/tasks/iteration-0/01-thing.md', criteria: 3 }]);
  assert.deepEqual(setToDone(null, done), [{ file: 'docs/tasks/iteration-0/01-thing.md', criteria: 3 }]);
});

test('a task that only moves to refined, stays in-progress or was already done is not asked for a table', () => {
  assert.deepEqual(setToDone(taskFile({ status: 'needs-refinement' }), taskFile({ status: 'refined' })), []);
  assert.deepEqual(setToDone(taskFile({ status: 'refined' }), taskFile({ status: 'in-progress' })), []);
  assert.deepEqual(setToDone(taskFile({ status: 'done' }), taskFile({ status: 'done', criteria: criteria3 })), []);
  assert.deepEqual(setToDone(null, taskFile({ status: 'done' }), ['README.md', 'docs/tasks/iteration-0.md']).length, 1);
});

// The command the Verify workflow runs, in a throwaway repository.
function prCheck({ before, after, body }) {
  const root = mkdtempSync(join(tmpdir(), 'check-tasks-pr-'));
  const git = (...args) => {
    const result = spawnSync('git', args, { cwd: root, encoding: 'utf8', env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@e', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@e' } });
    assert.equal(result.status, 0, result.stderr);
  };
  try {
    mkdirSync(join(root, 'scripts', 'lib'), { recursive: true });
    for (const file of ['check-tasks.mjs', 'lib/git.mjs', 'lib/main-script.mjs']) {
      writeFileSync(join(root, 'scripts', file), readFileSync(join(REPO, 'scripts', file)));
    }
    mkdirSync(join(root, 'docs', 'tasks', 'iteration-0'), { recursive: true });
    const task = join(root, 'docs', 'tasks', 'iteration-0', '01-thing.md');
    git('init', '--quiet', '-b', 'dev');
    writeFileSync(task, before);
    git('add', '.');
    git('commit', '--quiet', '-m', 'base');
    git('switch', '--quiet', '-c', 'work');
    writeFileSync(task, after);
    git('commit', '--quiet', '-a', '-m', 'done');
    const args = ['scripts/check-tasks.mjs', '--pr', 'dev'];
    if (body !== undefined) {
      writeFileSync(join(root, 'body.md'), body);
      args.push('--body-file', 'body.md');
    }
    return spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8' });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

const pr = (body) => prCheck({
  before: taskFile({ status: 'in-progress', criteria: criteria3 }),
  after: taskFile({ status: 'done', criteria: criteria3 }),
  body,
});

test('--pr with --body-file fails a PR that sets a task to done without the table, and passes with it', () => {
  const failing = pr(prBody(null));
  assert.equal(failing.status, 1);
  assert.match(failing.stderr, /01-thing\.md/);
  assert.equal(pr(prBody(`## ${VERIFIER_SECTION}\n\n${verdictTable(3)}`)).status, 0);
});

test('--pr without --body-file fails a PR that sets a task to done, so a workflow cannot skip the body', () => {
  const result = pr(undefined);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /--body-file/);
});

test('--pr passes without a body when no task goes to done', () => {
  const result = prCheck({ before: taskFile({ status: 'needs-refinement' }), after: taskFile({ status: 'refined' }) });
  assert.equal(result.status, 0, result.stderr);
});

// The heading the check reads is the one the people and agents who write the body are told.
test('the PR template and implement-task name the section the check reads', () => {
  const heading = `## ${VERIFIER_SECTION}`;
  const template = readFileSync(join(REPO, '.github', 'PULL_REQUEST_TEMPLATE.md'), 'utf8');
  assert.ok(template.split('\n').includes(heading), `the template has no "${heading}" heading`);
  const skill = readFileSync(join(REPO, '.claude', 'skills', 'implement-task', 'SKILL.md'), 'utf8');
  assert.ok(skill.includes(`\`${heading}\``), `implement-task does not name \`${heading}\``);
});
