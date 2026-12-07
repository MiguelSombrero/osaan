import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkArchitectureDoc, LIMITS } from './check-architecture-doc.mjs';

const words = (count) => Array.from({ length: count }, (_, i) => `w${i}`).join(' ');

function doc({ overview = 'Osaan finds employees by skill.', decisions } = {}) {
  const rows = decisions ?? ['| Hexagonal services | Layered | Rules testable in isolation |'];
  return [
    '# Osaan Architecture',
    '',
    '## System overview',
    '',
    overview,
    '',
    '## Key decisions',
    '',
    '| Decision | Rejected | Why |',
    '|---|---|---|',
    ...rows,
    '',
    '## Where details live',
    '',
    'The component CLAUDE.md files.',
    '',
  ].join('\n');
}

test('a short document with a decisions table passes', () => {
  assert.deepEqual(checkArchitectureDoc(doc()), []);
});

test('the word budget counts every section, not only the decisions', () => {
  const errors = checkArchitectureDoc(doc({ overview: words(LIMITS.words) }));
  assert.equal(errors.length, 1);
  assert.match(errors[0], /words/);
});

test('table separators and pipes are not counted as words', () => {
  const rows = Array.from({ length: 300 }, () => '| a | b | c |');
  assert.deepEqual(checkArchitectureDoc(doc({ decisions: rows })), []);
});

test('a paragraph in Key decisions fails, so prose cannot grow back', () => {
  const errors = checkArchitectureDoc(doc({ decisions: ['| A | B | C |', '', 'Some prose about A.'] }));
  assert.equal(errors.length, 1);
  assert.match(errors[0], /Some prose about A/);
});

test('a decision row over the row budget fails and names the row', () => {
  const long = `| Long decision ${words(LIMITS.rowWords)} | B | C |`;
  const errors = checkArchitectureDoc(doc({ decisions: [long] }));
  assert.equal(errors.length, 1);
  assert.match(errors[0], /Long decision/);
});

test('a row at the row budget passes', () => {
  const row = `| ${words(LIMITS.rowWords - 2)} | B | C |`;
  assert.deepEqual(checkArchitectureDoc(doc({ decisions: [row] })), []);
});

test('a missing Key decisions section fails', () => {
  const errors = checkArchitectureDoc('# Osaan Architecture\n\nNo decisions.\n');
  assert.equal(errors.length, 1);
  assert.match(errors[0], /Key decisions/);
});
