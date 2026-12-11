// The surviving mutants of PIT's XML report and Stryker's JSON report, in one shape:
// `{ scope, location, mutation, tests }`. A mutant no test covers counts as surviving.

const MAX_TESTS_SHOWN = 8;

const decodeEntities = (text) =>
  text.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&apos;', "'").replaceAll('&amp;', '&');

const tagText = (body, tag) => decodeEntities(new RegExp(`<${tag}>([^<]*)</${tag}>`).exec(body)?.[1] ?? '');

// `pkg.Class.[engine:junit-jupiter]/[class:pkg.Class]/[method:name()]` -> `Class.name()`
function pitTestName(id) {
  const cls = /\[class:([^\]]+)\]/.exec(id)?.[1]?.split('.').pop();
  const method = /\[(?:method|test-template):([^\]]+)\]/.exec(id)?.[1];
  return cls && method ? `${cls}.${method}` : id;
}

export function pitSurvivors(xml, scope) {
  let total = 0;
  const survivors = [];
  for (const [, attributes, body] of xml.matchAll(/<mutation ([^>]*)>(.*?)<\/mutation>/gs)) {
    total += 1;
    const status = /status='([A-Z_]+)'/.exec(attributes)?.[1];
    if (status !== 'SURVIVED' && status !== 'NO_COVERAGE') continue;
    const mutator = tagText(body, 'mutator').split('.').pop().replace(/Mutator$/, '');
    const ran = [...new Set([...tagText(body, 'succeedingTests').split('|'), ...tagText(body, 'coveringTests').split('|')])];
    survivors.push({
      scope,
      location: `${tagText(body, 'sourceFile')}:${tagText(body, 'lineNumber')}`,
      mutation: `${mutator}: ${tagText(body, 'description')}`,
      tests: ran.filter(Boolean).map(pitTestName),
    });
  }
  return { total, survivors };
}

// Stryker's lines and columns are 1-based.
function originalText(source, { start, end }) {
  const lines = source.split('\n');
  if (start.line === end.line) return lines[start.line - 1].slice(start.column - 1, end.column - 1);
  return `${lines[start.line - 1].slice(start.column - 1)} …`;
}

export function strykerSurvivors(report, scope) {
  const testNames = new Map();
  for (const [file, { tests }] of Object.entries(report.testFiles ?? {})) {
    for (const { id, name } of tests) testNames.set(id, `${file}: ${name}`);
  }
  let total = 0;
  const survivors = [];
  for (const [file, { source, mutants }] of Object.entries(report.files)) {
    for (const mutant of mutants) {
      total += 1;
      if (mutant.status !== 'Survived' && mutant.status !== 'NoCoverage') continue;
      survivors.push({
        scope,
        location: `${file}:${mutant.location.start.line}`,
        mutation: `${mutant.mutatorName}: ${originalText(source, mutant.location)} → ${mutant.replacement}`,
        tests: (mutant.coveredBy ?? []).map((id) => testNames.get(id) ?? id),
      });
    }
  }
  return { total, survivors };
}

export function formatSurvivors(survivors) {
  if (survivors.length === 0) return 'No surviving mutants in the changed code.';
  const lines = [];
  for (const { scope, location, mutation, tests } of survivors) {
    lines.push(`${scope}  ${location}  ${mutation}`);
    if (tests.length === 0) lines.push('    no test covers it');
    else {
      const shown = tests.slice(0, MAX_TESTS_SHOWN).join('; ');
      const more = tests.length > MAX_TESTS_SHOWN ? ` (+${tests.length - MAX_TESTS_SHOWN} more)` : '';
      lines.push(`    tests that ran: ${shown}${more}`);
    }
  }
  return lines.join('\n');
}
