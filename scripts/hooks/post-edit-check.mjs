#!/usr/bin/env node
// PostToolUse hook for Claude Code's Edit|Write (.claude/settings.json) and
// Codex's apply_patch (.codex/hooks.json): runs the fast checkers that cover
// the edited files, each once, and reports a failure to the agent in the same
// turn. It only warns: a checker may be red mid-task, and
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
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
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

// The checks that cover `files`, paths relative to the root: each checker
// once, and ESLint once per UI package for all of its edited files.
export function checksFor(files) {
  const names = new Set();
  const linted = new Map();
  for (const file of files) {
    if (file.startsWith('docs/tasks/')) names.add('check-tasks');
    if (/\.md$/i.test(file)) names.add('check-markdown-links');
    if (YAML.test(file) || (file.startsWith('environments/') && file.endsWith('.json'))) names.add('check-secrets');
    // The layout check also catches an ArgoCD resource written anywhere outside argocd/.
    if (YAML.test(file) || /^(argocd|charts|environments)\//.test(file)) names.add('check-gitops-layout');
    if (COMPOSE_FILES.has(file)) names.add('check-compose-versions');
    // About 5 s: it renders every Application, so only an Application edit runs
    // it; apps.json says which Applications the ApplicationSets make.
    if (file.startsWith('argocd/apps/') || file === 'apps.json') names.add('memory-budget');

    const pkg = LINTED.find(({ dir }) => file.startsWith(`${dir}/`));
    const inPackage = pkg && file.slice(pkg.dir.length + 1);
    // A deleted or moved-away file would fail ESLint for not being there.
    if (pkg && SOURCE.test(file) && !inPackage.split('/').includes('node_modules') && existsSync(join(ROOT, file))) {
      linted.set(pkg, [...(linted.get(pkg) ?? []), inPackage]);
    }
  }
  const checks = [...names].map(checker);
  for (const [pkg, inPackage] of linted) {
    const eslint = join(ROOT, pkg.dir, 'node_modules', '.bin', 'eslint');
    if (!existsSync(eslint)) continue;
    const args = [...pkg.flags, '--no-warn-ignored', ...inPackage];
    checks.push({ label: `cd ${pkg.dir} && npx eslint ${args.join(' ')}`, cmd: eslint, args, cwd: join(ROOT, pkg.dir) });
  }
  return checks;
}

// A file header of an apply_patch patch. Its content lines start with +, -
// or a space, so they never match.
const PATCH_FILE = /^\*\*\* (?:(?:Add|Update|Delete) File|Move to): (.+)$/gm;

// The absolute paths a hook payload edited. Claude Code's Edit and Write name
// one in tool_input.file_path. Codex's apply_patch has only the patch text in
// tool_input.command, whose headers name the files relative to the session's
// cwd.
export function editedPaths(payload) {
  const input = payload?.tool_input;
  if (typeof input?.file_path === 'string') return [input.file_path];
  if (typeof input?.command !== 'string') return [];
  const cwd = typeof payload.cwd === 'string' && isAbsolute(payload.cwd) ? payload.cwd : null;
  return [...input.command.matchAll(PATCH_FILE)]
    .map(([, path]) => path.trim())
    .map((path) => (isAbsolute(path) ? path : cwd && resolve(cwd, path)))
    .filter(Boolean);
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

export function report(files, failures) {
  const file = files.join(', ');
  const names = failures.map((f) => f.label).join(', ');
  const details = failures.map((f) => `$ ${f.label}\n${f.output.slice(-4000)}`).join('\n\n');
  return {
    systemMessage: `post-edit-check: ${file} fails ${names}; reported to the agent`,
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
  const files = [...new Set(editedPaths(payload).map(repositoryPath).filter(Boolean))];
  if (files.length === 0) return;
  const failures = checksFor(files).map(run).filter(Boolean);
  if (failures.length > 0) process.stdout.write(JSON.stringify(report(files, failures)));
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) main();
