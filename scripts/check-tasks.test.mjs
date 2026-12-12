import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkTasks, tasksLeftInProgress } from './check-tasks.mjs';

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
