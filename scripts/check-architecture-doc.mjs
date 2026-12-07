#!/usr/bin/env node
// Usage: node scripts/check-architecture-doc.mjs [repository-root]
//
// Keeps docs/architecture.md an overview: a word budget for the whole file, and
// Key decisions as one table row each, so prose cannot grow back into it.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const LIMITS = { words: 1500, rowWords: 40 };

const FILE = 'docs/architecture.md';
const FULL = 'merge or drop a decision rather than raise the limit';

const countWords = (text) => text.split(/\s+/).filter((token) => /[\p{L}\p{N}]/u.test(token)).length;

export function checkArchitectureDoc(text) {
  const errors = [];
  const total = countWords(text);
  if (total > LIMITS.words) {
    errors.push(`${FILE} has ${total} words, over its budget of ${LIMITS.words}: shorten it or ${FULL}`);
  }

  const lines = text.split('\n');
  const start = lines.findIndex((line) => /^## Key decisions\s*$/.test(line));
  if (start === -1) return [...errors, `${FILE} has no "## Key decisions" section`];
  const end = lines.findIndex((line, index) => index > start && /^#{1,2} /.test(line));
  const section = lines.slice(start + 1, end === -1 ? undefined : end);

  for (const line of section) {
    const trimmed = line.trim();
    if (trimmed === '' || /^\|[\s|:-]+\|$/.test(trimmed)) continue;
    if (!trimmed.startsWith('|')) {
      errors.push(`${FILE}: Key decisions holds only the table, one row per decision: "${trimmed.slice(0, 60)}"`);
      continue;
    }
    const rowWords = countWords(trimmed);
    if (rowWords > LIMITS.rowWords) {
      errors.push(`${FILE}: a decision row has ${rowWords} words, over ${LIMITS.rowWords}: "${trimmed.slice(0, 60)}"`);
    }
  }
  return errors;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = resolve(process.argv[2] ?? '.');
  const errors = checkArchitectureDoc(readFileSync(resolve(root, FILE), 'utf8'));
  for (const error of errors) console.error(error);
  if (errors.length > 0) process.exit(1);
  console.log(`${FILE}: within budget`);
}
