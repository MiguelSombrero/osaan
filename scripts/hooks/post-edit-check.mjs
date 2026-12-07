#!/usr/bin/env node
// Claude Code PostToolUse hook on Edit|Write (.claude/settings.json): runs the
// fast checkers that cover the edited file and reports a failure to the agent
// in the same turn. It only warns: a checker may be red mid-task, and
// `make verify`, the pre-push hook and CI stay the gates. A pass prints
// nothing.
//
// The repository root is this script's own, never the session's working
// directory, so an edit in another worktree or outside the repository runs
// nothing. Every route stays under about 5 s; Java gets none, since nothing
// that fast checks it.
//
// Usage: the hook payload (JSON) on stdin.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { COMPONENTS as COMPOSE_COMPONENTS } from '../check-compose-versions.mjs';

const ROOT = realpathSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..'));
const TIMEOUT_MS = 20_000;
const YAML = /\.(ya?ml)(\.example)?$/;
const COMPOSE_FILES = new Set(['docker-compose.yaml', ...COMPOSE_COMPONENTS.map((c) => c.file)]);

// The UI packages and the flags of their own lint script.
const LINTED = [
  { dir: 'ui/osaan-ui', flags: [] },
  { dir: 'ui/osaan-admin-ui/frontend', flags: ['--max-warnings=0'] },
  { dir: 'ui/osaan-admin-ui/backend', flags: ['--max-warnings=0'] },
];
const SOURCE = /\.(ts|tsx|js|jsx|mjs|cjs)$/;

const checker = (name) => ({ label: `node scripts/${name}.mjs`, cmd: process.execPath, args: [join(ROOT, 'scripts', `${name}.mjs`)], cwd: ROOT });

// The checks that cover `file`, a path relative to the root.
export function checksFor(file) {
  const checks = [];
  if (file.startsWith('docs/tasks/')) checks.push(checker('check-tasks'));
  if (/\.md$/i.test(file)) checks.push(checker('check-markdown-links'));
  if (YAML.test(file) || (file.startsWith('environments/') && file.endsWith('.json'))) checks.push(checker('check-secrets'));
  // The layout check also catches an ArgoCD resource written anywhere outside argocd/.
  if (YAML.test(file) || /^(argocd|charts|environments)\//.test(file)) checks.push(checker('check-gitops-layout'));
  if (COMPOSE_FILES.has(file)) checks.push(checker('check-compose-versions'));
  // About 5 s: it renders every Application, so only an Application edit runs it.
  if (file.startsWith('argocd/apps/')) checks.push(checker('memory-budget'));

  const pkg = LINTED.find(({ dir }) => file.startsWith(`${dir}/`));
  const eslint = pkg && join(ROOT, pkg.dir, 'node_modules', '.bin', 'eslint');
  const inPackage = pkg && file.slice(pkg.dir.length + 1);
  if (pkg && SOURCE.test(file) && !inPackage.split('/').includes('node_modules') && existsSync(eslint)) {
    const args = [...pkg.flags, '--no-warn-ignored', inPackage];
    checks.push({ label: `cd ${pkg.dir} && npx eslint ${args.join(' ')}`, cmd: eslint, args, cwd: join(ROOT, pkg.dir) });
  }
  return checks;
}

// The edited path relative to the root, or null when it lies outside this
// worktree: outside the root, or inside a nested checkout (another worktree
// under .claude/worktrees/ has its own .git).
export function repositoryPath(filePath) {
  if (typeof filePath !== 'string' || !isAbsolute(filePath)) return null;
  let dir = dirname(filePath);
  while (!existsSync(dir) && dirname(dir) !== dir) dir = dirname(dir);
  const real = join(realpathSync(dir), relative(dir, filePath));
  const rel = relative(ROOT, real);
  const parts = rel.split(sep);
  if (rel === '' || parts[0] === '..' || isAbsolute(rel)) return null;
  for (let i = 1; i < parts.length; i++) {
    if (existsSync(join(ROOT, ...parts.slice(0, i), '.git'))) return null;
  }
  return parts.join('/');
}

function run({ label, cmd, args, cwd }) {
  const result = spawnSync(cmd, args, { cwd, encoding: 'utf8', timeout: TIMEOUT_MS });
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`.trim();
  if (result.error?.code === 'ETIMEDOUT') return { label, output: `did not finish in ${TIMEOUT_MS / 1000} s\n${output}` };
  if (result.error) return { label, output: result.error.message };
  return result.status === 0 ? null : { label, output };
}

export function report(file, failures) {
  const names = failures.map((f) => f.label).join(', ');
  const details = failures.map((f) => `$ ${f.label}\n${f.output.slice(-4000)}`).join('\n\n');
  return {
    systemMessage: `post-edit-check: ${file} fails ${names}; reported to Claude`,
    hookSpecificOutput: {
      hookEventName: 'PostToolUse',
      additionalContext:
        `Your edit to ${file} fails ${failures.length === 1 ? 'a check' : 'checks'} that \`make verify\` runs. ` +
        'Fix it before moving on, unless a later edit in your plan fixes it ' +
        '(for example a task file written before its table row).\n\n' + details,
    },
  };
}

function main() {
  let payload;
  try {
    payload = JSON.parse(readFileSync(0, 'utf8'));
  } catch {
    return;
  }
  const file = repositoryPath(payload?.tool_input?.file_path);
  if (!file) return;
  const failures = checksFor(file).map(run).filter(Boolean);
  if (failures.length > 0) process.stdout.write(JSON.stringify(report(file, failures)));
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) main();
