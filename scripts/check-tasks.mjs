#!/usr/bin/env node
// Checks docs/tasks/ against docs/tasks/TASK_TEMPLATE.md.
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const STATUSES = ['needs-refinement', 'refined', 'in-progress', 'done', 'dropped'];
const SECTIONS = ['Why', 'Scope', 'Constraints', 'Open questions', 'Acceptance criteria'];
const PAST_REFINEMENT = ['refined', 'in-progress', 'done'];
// A criterion counts as automated when it names the command in backticks.
const AUTOMATED_TEST = /`[^`]*(test|make verify|mvn|playwright|vitest)[^`]*`/i;
const DESIGN_CHOICE = 'The PO chose a direction, quoted here';
const QUOTE = /"[^"]*[^"\s][^"]*"|“[^“”]*[^“”\s][^“”]*”/;

export function sectionsOf(text) {
  const sections = [];
  let current = null;
  let inFence = false;
  for (const line of text.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
    const heading = !inFence && line.match(/^## (.+?)\s*$/);
    if (heading) {
      current = { name: heading[1], body: [] };
      sections.push(current);
    } else if (current) {
      current.body.push(line);
    }
  }
  return sections.map(({ name, body }) => ({ name, body: body.join('\n').trim() }));
}

// A criterion with the indented lines it wraps onto, as one line.
function criteriaOf(body) {
  const criteria = [];
  let wrapping = false;
  for (const line of body.split('\n')) {
    if (/^- \[[ x]\]/.test(line)) {
      criteria.push(line);
      wrapping = true;
    } else if (wrapping && /^\s+\S/.test(line)) {
      criteria[criteria.length - 1] += ` ${line.trim()}`;
    } else {
      wrapping = false;
    }
  }
  return criteria;
}

function checkDesignChoice(criteria, status) {
  const choice = criteria.find((c) => c.includes(DESIGN_CHOICE));
  if (!choice) return [`design task without the criterion "${DESIGN_CHOICE}"`];
  const quoted = QUOTE.test(choice.slice(choice.indexOf(DESIGN_CHOICE)));
  if (status === 'done' && !(choice.startsWith('- [x]') && quoted)) {
    return ["done, but the PO's choice is not ticked and quoted"];
  }
  return [];
}

export function metaValue(text, key) {
  const match = text.match(new RegExp(`^- \\*\\*${key}:\\*\\* (.+)$`, 'm'));
  return match ? match[1].trim() : null;
}

function parseTask(file, text) {
  const errors = [];
  const fileId = file.match(/^(\d+)-/)?.[1];
  const heading = text.match(/^# Task (\d+): (.+)$/m);
  if (!fileId) errors.push('file name must start with the task number, as NN-slug.md');
  if (!heading) {
    errors.push('missing "# Task NN: Title" heading');
  } else if (fileId && heading[1] !== fileId) {
    errors.push(`heading says task ${heading[1]}, file name says ${fileId}`);
  }

  const status = metaValue(text, 'Status');
  if (!status) errors.push('missing "Status"');
  else if (!STATUSES.includes(status)) errors.push(`invalid status "${status}"`);

  const sections = sectionsOf(text);
  const names = sections.map((s) => s.name);
  for (const name of names) {
    if (!SECTIONS.includes(name)) errors.push(`unknown section "${name}"`);
  }
  for (const name of SECTIONS) {
    if (!names.includes(name)) errors.push(`missing section "${name}"`);
  }
  const known = names.filter((n) => SECTIONS.includes(n));
  const expected = SECTIONS.filter((n) => known.includes(n));
  if (known.join('|') !== expected.join('|')) errors.push('sections out of order');

  const body = (name) => sections.find((s) => s.name === name)?.body ?? '';
  const criteria = criteriaOf(body('Acceptance criteria'));

  const kind = metaValue(text, 'Kind');
  if (kind && kind !== 'design') errors.push(`invalid kind "${kind}"`);
  if (kind === 'design' && status !== 'dropped') errors.push(...checkDesignChoice(criteria, status));

  if (PAST_REFINEMENT.includes(status)) {
    if (body('Open questions') !== '**None.**') {
      errors.push('open questions must be "**None.**" once refined');
    }
    if (!criteria.some((line) => AUTOMATED_TEST.test(line))) {
      errors.push('no acceptance criterion names an automated test');
    }
  }
  if (status === 'done' && criteria.some((line) => line.startsWith('- [ ]'))) {
    errors.push('done but has unticked acceptance criteria');
  }

  const coversLine = metaValue(text, 'Covers');
  const covers = coversLine && coversLine !== 'none' ? coversLine.split(/,\s*/) : [];
  return { id: fileId, title: heading?.[2].trim(), status, coversLine, covers, errors };
}

function parseIteration(text) {
  const rows = [];
  for (const line of text.split('\n')) {
    const row = line.match(/^\| \[(\d+)\]\(([^)]+)\) \| (.+?) \| (\S+) \|$/);
    if (row) rows.push({ id: row[1], path: row[2], title: row[3], status: row[4] });
  }
  const doneWhen = [...text.matchAll(/^- \*\*(DW-\d+):\*\*/gm)].map((m) => m[1]);
  return { rows, doneWhen };
}

function checkIteration(tasksDir, name) {
  const errors = [];
  const iterationPath = join(tasksDir, name);
  const taskDir = iterationPath.replace(/\.md$/, '');
  if (!existsSync(taskDir)) return errors;

  const { rows, doneWhen } = parseIteration(readFileSync(iterationPath, 'utf8'));
  const tasks = new Map();
  for (const file of readdirSync(taskDir).filter((f) => f.endsWith('.md')).sort()) {
    const task = parseTask(file, readFileSync(join(taskDir, file), 'utf8'));
    tasks.set(file, task);
    const where = relative(tasksDir, join(taskDir, file));
    errors.push(...task.errors.map((e) => `${where}: ${e}`));
    if (doneWhen.length > 0) {
      if (!task.coversLine) errors.push(`${where}: missing "Covers"`);
      for (const id of task.covers) {
        if (!doneWhen.includes(id)) errors.push(`${where}: covers unknown ${id}`);
      }
    }
  }

  const rowFiles = new Set();
  for (const row of rows) {
    const file = row.path.split('/').pop();
    rowFiles.add(file);
    const task = tasks.get(file);
    if (!task) {
      errors.push(`${name}: row ${row.id} links to a missing file ${row.path}`);
      continue;
    }
    if (row.title !== task.title) {
      errors.push(`${name}: row ${row.id} title "${row.title}" differs from the file's "${task.title}"`);
    }
    if (row.status !== task.status) {
      errors.push(`${name}: row ${row.id} status "${row.status}" differs from the file's "${task.status}"`);
    }
  }
  for (const file of tasks.keys()) {
    if (!rowFiles.has(file)) errors.push(`${name}: ${file} has no row in the task table`);
  }

  const live = [...tasks.values()].filter((t) => t.status !== 'dropped');
  for (const id of doneWhen) {
    if (!live.some((t) => t.covers.includes(id))) errors.push(`${name}: ${id} is covered by no live task`);
  }
  return errors;
}

export function checkTasks(tasksDir) {
  return readdirSync(tasksDir)
    .filter((f) => /^iteration-\d+\.md$/.test(f))
    .sort()
    .flatMap((name) => checkIteration(tasksDir, name));
}

export const TASK_FILE = /^docs\/tasks\/iteration-\d+\/\d+-[^/]+\.md$/;

// A deleted file is in no status.
export function tasksLeftInProgress(root, changedFiles) {
  return changedFiles
    .filter((file) => TASK_FILE.test(file) && existsSync(join(root, file)))
    .filter((file) => metaValue(readFileSync(join(root, file), 'utf8'), 'Status') === 'in-progress')
    .map((file) => `${file}: still in-progress; open the pull request when the task is done`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const pr = process.argv.indexOf('--pr');
  if (pr !== -1) {
    const base = process.argv[pr + 1];
    if (!base) {
      console.error('Usage: node scripts/check-tasks.mjs --pr <base>');
      process.exit(2);
    }
    const changed = execFileSync('git', ['diff', '--name-only', `${base}...HEAD`], { cwd: root, encoding: 'utf8' })
      .split('\n')
      .filter(Boolean);
    const errors = tasksLeftInProgress(root, changed);
    for (const error of errors) console.error(error);
    if (errors.length > 0) process.exit(1);
    console.log(`docs/tasks: no task left in-progress since ${base}`);
  } else {
    const errors = checkTasks(process.argv[2] ?? join(root, 'docs', 'tasks'));
    for (const error of errors) console.error(error);
    if (errors.length > 0) process.exit(1);
    console.log('docs/tasks: OK');
  }
}
