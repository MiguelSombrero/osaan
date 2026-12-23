#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { isMainScript } from './lib/main-script.mjs';

const FILE = 'docs/common-failures.md';
const COLUMNS = ['ID', 'Seen', 'Cause status', 'Symptom', 'Cause', 'Fix'];
const STATUSES = ['Confirmed', 'Suspected', 'Unknown'];

function cells(line) {
  // Shell pipelines and version ranges contain escaped pipes, even in code spans.
  const parts = line.replace(/\\[\\|]/g, '_').split('|');
  if (parts[0] || parts.at(-1)) return [];
  return parts.slice(1, -1).map((part) => part.trim());
}

function validSeen(seen) {
  let previous = '';
  for (const date of seen.split(/,\s*/)) {
    if (date === 'unknown') continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < previous) return false;
    const time = Date.parse(date);
    if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== date) return false;
    previous = date;
  }
  return true;
}

// Each recorded failure's ID and cause status.
export const failureStatuses = (text) =>
  new Map(text.split(/\r?\n/).map((line) => cells(line.trim())).filter(([, , status]) => STATUSES.includes(status)).map(([id, , status]) => [id, status]));

export function checkCommonFailures(text) {
  const lines = text.trimEnd().split(/\r?\n/).map((line) => line.trim());
  const section = lines.indexOf('## Failures');
  if (section < 0) return [`${FILE}: missing ## Failures`];
  let start = section + 1;
  while (lines[start] === '') start++;
  const headings = cells(lines[start] ?? '');
  const divider = cells(lines[start + 1] ?? '');
  if (headings.join('|') !== COLUMNS.join('|') || divider.length !== COLUMNS.length || !divider.every((cell) => /^:?-+:?$/.test(cell))) {
    return [`${FILE}:${start + 1}: expected a table with columns ${COLUMNS.join(', ')}`];
  }

  const errors = [];
  const ids = new Map();
  for (let i = start + 2; i < lines.length; i++) {
    const where = `${FILE}:${i + 1}`;
    const fields = cells(lines[i]);
    if (fields.length !== COLUMNS.length || fields.includes('')) {
      errors.push(`${where}: expected six nonempty cells, escape literal pipes as \\|`);
      continue;
    }
    const [id, seen, status] = fields;
    if (!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(id)) errors.push(`${where}: invalid ID "${id}", use a lowercase slug`);
    if (ids.has(id)) errors.push(`${where}: duplicate ID "${id}", first used on line ${ids.get(id)}`);
    else ids.set(id, i + 1);
    if (!validSeen(seen)) errors.push(`${where}: Seen must list YYYY-MM-DD dates in order or unknown, separated by commas`);
    if (!STATUSES.includes(status)) errors.push(`${where}: Cause status must be one of ${STATUSES.join(', ')}`);
  }
  return errors;
}

if (isMainScript(import.meta.url)) {
  const errors = checkCommonFailures(readFileSync(new URL(`../${FILE}`, import.meta.url), 'utf8'));
  for (const error of errors) console.error(error);
  if (errors.length) process.exit(1);
  console.log(`${FILE}: valid failure records`);
}
