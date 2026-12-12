import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatSurvivors, pitSurvivors, strykerSurvivors } from './mutation-report.mjs';

const TEST_ID = '[engine:junit-jupiter]/[class:a.b.SkillServiceTest]/[method:createSkill_validName_saves()]';
const pitMutation = ({ status, tests = '', line = 31, description = 'changed conditional boundary' }) =>
  `<mutation detected='${status === 'KILLED'}' status='${status}' numberOfTestsRun='1'>` +
  '<sourceFile>SkillService.java</sourceFile><mutatedClass>a.b.SkillService</mutatedClass>' +
  `<mutatedMethod>createSkill</mutatedMethod><lineNumber>${line}</lineNumber>` +
  '<mutator>org.pitest.mutationtest.engine.gregor.mutators.ConditionalsBoundaryMutator</mutator>' +
  `<killingTests></killingTests><succeedingTests>${tests}</succeedingTests>` +
  `<coveringTests>${tests}</coveringTests><description>${description}</description></mutation>`;

test('PIT: reports survivors and mutants no test covers, with the tests that ran', () => {
  const xml = `<mutations partial="true">\n${[
    pitMutation({ status: 'SURVIVED', tests: `a.b.SkillServiceTest.${TEST_ID}`, description: 'changed conditional boundary &lt; to &lt;=' }),
    pitMutation({ status: 'NO_COVERAGE', line: 40 }),
    pitMutation({ status: 'KILLED' }),
  ].join('\n')}\n</mutations>`;

  const { total, survivors } = pitSurvivors(xml, 'skill-service');

  assert.equal(total, 3);
  assert.deepEqual(survivors, [
    {
      scope: 'skill-service',
      location: 'SkillService.java:31',
      mutation: 'ConditionalsBoundary: changed conditional boundary < to <=',
      tests: ['SkillServiceTest.createSkill_validName_saves()'],
    },
    { scope: 'skill-service', location: 'SkillService.java:40', mutation: 'ConditionalsBoundary: changed conditional boundary', tests: [] },
  ]);
});

const strykerReport = (mutants) => ({
  files: {
    'src/lib/limit.ts': {
      source: 'export const limit = (n: number) => (n > 10 ? 10 : n);\n',
      mutants,
    },
  },
  testFiles: {
    'src/lib/__tests__/limit.test.ts': { tests: [{ id: '7', name: 'limit caps at ten' }] },
  },
});

test('Stryker: reports survivors with the mutated text and the tests that covered them', () => {
  const report = strykerReport([
    {
      id: '1',
      mutatorName: 'EqualityOperator',
      replacement: 'n >= 10',
      status: 'Survived',
      coveredBy: ['7'],
      location: { start: { line: 1, column: 38 }, end: { line: 1, column: 44 } },
    },
    { id: '2', mutatorName: 'BooleanLiteral', replacement: 'true', status: 'NoCoverage', coveredBy: [], location: { start: { line: 1, column: 38 }, end: { line: 1, column: 44 } } },
    { id: '3', mutatorName: 'BooleanLiteral', replacement: 'false', status: 'Killed', coveredBy: ['7'], location: { start: { line: 1, column: 38 }, end: { line: 1, column: 44 } } },
    { id: '4', mutatorName: 'StringLiteral', replacement: '""', status: 'CompileError', coveredBy: [], location: { start: { line: 1, column: 1 }, end: { line: 1, column: 2 } } },
  ]);

  const { total, survivors } = strykerSurvivors(report, 'ui/osaan-ui');

  assert.equal(total, 4);
  assert.deepEqual(survivors, [
    { scope: 'ui/osaan-ui', location: 'src/lib/limit.ts:1', mutation: 'EqualityOperator: n > 10 → n >= 10', tests: ['src/lib/__tests__/limit.test.ts: limit caps at ten'] },
    { scope: 'ui/osaan-ui', location: 'src/lib/limit.ts:1', mutation: 'BooleanLiteral: n > 10 → true', tests: [] },
  ]);
});

test('lists each survivor with its tests, and says so when none survived', () => {
  const text = formatSurvivors([
    { scope: 'skill-service', location: 'SkillService.java:31', mutation: 'NullReturnVals: replaced return value with null', tests: ['SkillServiceTest.createSkill_validName_saves()'] },
    { scope: 'skill-service', location: 'SkillService.java:69', mutation: 'NullReturnVals: replaced return value with null', tests: [] },
  ]);

  assert.match(text, /skill-service\s+SkillService\.java:31\s+NullReturnVals: replaced return value with null/);
  assert.match(text, /tests that ran: SkillServiceTest\.createSkill_validName_saves\(\)/);
  assert.match(text, /SkillService\.java:69[^\n]*\n\s+no test covers it/);
  assert.match(formatSurvivors([]), /no surviving mutants/i);
});
