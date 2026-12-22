#!/usr/bin/env node
// `make mutation`: mutation testing of the code this branch changed against
// origin/dev, report-only. PIT for the Maven modules, Stryker for the UIs.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMainScript } from './lib/main-script.mjs';
import { acquire } from './locks.mjs';
import { formatSurvivors, pitSurvivors, strykerSurvivors } from './mutation-report.mjs';
import { selectMutationScope } from './mutation-scope.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
// com.github.miguelsombrero.osaan.<module>: the tests of a class may sit in any package of its module.
const MODULE_PACKAGE_SEGMENTS = 5;

// The tools' own output is long; it is shown only when one fails.
function runTool(command, args, cwd) {
  const result = spawnSync(command, args, { cwd, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (result.status !== 0) process.stderr.write(`${result.stdout ?? ''}${result.stderr ?? ''}`);
  return result.status === 0;
}

const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);

// Everything that differs from where the branch left `base`, uncommitted and untracked files included.
export function changedFiles(base) {
  const mergeBase = git('merge-base', base, 'HEAD')[0];
  return [...new Set([...git('diff', '--name-only', '--diff-filter=d', mergeBase), ...git('ls-files', '--others', '--exclude-standard')])];
}

function runPit({ module, classes }, tests) {
  const patterns = classes.flatMap((name) => [name, `${name}$*`]);
  const packages = [...new Set(classes.map((name) => `${name.split('.').slice(0, MODULE_PACKAGE_SEGMENTS).join('.')}.*`))];
  const report = join(ROOT, 'microservices', module, 'target/pit-reports/mutations.xml');
  rmSync(report, { force: true });
  console.log(`\nPIT: ${module}, ${classes.length} changed class(es)`);
  const args = ['-B', '--no-transfer-progress', '-pl', module, '-am', 'test-compile', 'org.pitest:pitest-maven:mutationCoverage',
    `-DtargetClasses=${patterns.join(',')}`, `-DtargetTests=${tests ?? packages.join(',')}`];
  if (!runTool('./mvnw', args, join(ROOT, 'microservices')) || !existsSync(report)) throw new Error(`PIT did not finish for ${module}`);
  return pitSurvivors(readFileSync(report, 'utf8'), module);
}

// Stryker reads `--mutate` entries as globs, where a Next.js `[id]` is a character class.
// A backslash cannot escape it: Stryker turns backslashes into slashes.
const literalGlob = (file) => file.replaceAll('[', '[[]');

// The binary itself, not npx: npm runs it through `sh`, which expands a lone `[[]id]` back to `[id]`.
export function launchStryker(dir, files) {
  return runTool(join(dir, 'node_modules/.bin/stryker'), ['run', '--mutate', files.map(literalGlob).join(',')], dir);
}

function runStryker({ project, files }) {
  const dir = join(ROOT, project);
  const report = join(dir, 'reports/mutation/mutation.json');
  if (!existsSync(join(dir, 'node_modules/.bin/stryker'))) throw new Error(`Stryker is not installed: run npm ci in ${project}`);
  rmSync(report, { force: true });
  console.log(`\nStryker: ${project}, ${files.length} changed file(s)`);
  if (!launchStryker(dir, files) || !existsSync(report)) throw new Error(`Stryker did not finish for ${project}`);
  return strykerSurvivors(JSON.parse(readFileSync(report, 'utf8')), project);
}

function main(args) {
  const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  const base = option('--base') ?? 'origin/dev';
  const scope = selectMutationScope(changedFiles(base));
  if (scope.java.length === 0 && scope.ui.length === 0) {
    console.log(`No changed production Java class or osaan-ui / osaan-admin-ui frontend file against ${base}: nothing to mutate.`);
    return;
  }
  const runs = [
    ...scope.java.map((target) => () => runPit(target, option('--tests'))),
    ...scope.ui.map((target) => () => runStryker(target)),
  ];
  const survivors = [];
  let total = 0;
  const lock = acquire({ command: 'mutation', maven: scope.java.length > 0 });
  try {
    for (const run of runs) {
      const result = run();
      total += result.total;
      survivors.push(...result.survivors);
    }
  } finally {
    lock.release();
  }
  console.log(`\n${total} mutants in the changed code, ${survivors.length} surviving.\n`);
  console.log(formatSurvivors(survivors));
}

if (isMainScript(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
