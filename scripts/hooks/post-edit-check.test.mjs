import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOOK = join(dirname(fileURLToPath(import.meta.url)), 'post-edit-check.mjs');
const CHECKERS = ['check-tasks', 'check-markdown-links', 'check-secrets', 'check-gitops-layout', 'check-compose-versions', 'memory-budget'];

// A worktree with the real hook and a stub for every checker. Each stub logs
// its name and fails when fail/<name> exists, so a test sees what ran without
// running the real checkers against fixture files.
function worktree() {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'post-edit-check-')));
  const log = join(root, 'ran.log');
  mkdirSync(join(root, '.git'));
  mkdirSync(join(root, 'scripts', 'hooks'), { recursive: true });
  mkdirSync(join(root, 'fail'));
  copyFileSync(HOOK, join(root, 'scripts', 'hooks', 'post-edit-check.mjs'));
  for (const name of CHECKERS) {
    const exports = name === 'check-compose-versions'
      ? "export const COMPONENTS = [{ service: 'rabbitmq', file: 'environments/osaan-dev/platform/rabbitmq/rabbitmq.yaml' }];\n"
      : '';
    writeFileSync(join(root, 'scripts', `${name}.mjs`), `${exports}
import { appendFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  appendFileSync(${JSON.stringify(log)}, '${name}\\n');
  if (existsSync(${JSON.stringify(join(root, 'fail', name))})) {
    console.error('${name}: broken by the edit');
    process.exit(1);
  }
}
`);
  }
  // osaan-ui has its dependencies installed; the admin backend has none.
  const bin = join(root, 'ui', 'osaan-ui', 'node_modules', '.bin');
  mkdirSync(bin, { recursive: true });
  mkdirSync(join(root, 'ui', 'osaan-admin-ui', 'backend', 'src'), { recursive: true });
  writeFileSync(join(bin, 'eslint'), `#!/bin/sh
echo "eslint $*" >> '${log}'
if [ -e '${join(root, 'fail', 'eslint')}' ]; then echo "src/app/page.tsx: 'x' is defined but never used"; exit 1; fi
`);
  chmodSync(join(bin, 'eslint'), 0o755);

  const run = (payload) => {
    rmSync(log, { force: true });
    const result = spawnSync(process.execPath, [join(root, 'scripts', 'hooks', 'post-edit-check.mjs')], {
      input: typeof payload === 'string' ? payload : JSON.stringify(payload),
      encoding: 'utf8',
    });
    const ran = existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n') : [];
    return { ...result, ran };
  };
  const edit = (file, tool = 'Edit') => run({
    hook_event_name: 'PostToolUse',
    cwd: root,
    tool_name: tool,
    tool_input: { file_path: join(root, file) },
  });
  const fail = (name) => writeFileSync(join(root, 'fail', name), '');
  return { root, run, edit, fail, cleanup: () => rmSync(root, { recursive: true, force: true }) };
}

const ROUTES = [
  ['docs/tasks/iteration-3/04-thing.md', ['check-markdown-links', 'check-tasks']],
  ['README.md', ['check-markdown-links']],
  ['environments/osaan-dev/secrets/keycloak.enc.yaml', ['check-gitops-layout', 'check-secrets']],
  ['environments/osaan-dev/keycloak/realm.json', ['check-gitops-layout', 'check-secrets']],
  ['charts/osaan-app/templates/_helpers.tpl', ['check-gitops-layout']],
  ['argocd/apps/valkey-app.yaml', ['check-gitops-layout', 'check-secrets', 'memory-budget']],
  ['argocd/projects/osaan.yaml', ['check-gitops-layout', 'check-secrets']],
  ['docker-compose.yaml', ['check-compose-versions', 'check-gitops-layout', 'check-secrets']],
  ['environments/osaan-dev/platform/rabbitmq/rabbitmq.yaml', ['check-compose-versions', 'check-gitops-layout', 'check-secrets']],
  ['ui/osaan-ui/src/app/page.tsx', ['eslint --no-warn-ignored src/app/page.tsx']],
  ['ui/osaan-admin-ui/backend/src/app.js', []],
  ['microservices/employee-service/src/main/java/Employee.java', []],
];

for (const [file, expected] of ROUTES) {
  test(`an edit to ${file} runs ${expected.join(', ') || 'nothing'} and a pass prints nothing`, (t) => {
    const w = worktree();
    t.after(w.cleanup);
    const { status, stdout, ran } = w.edit(file);
    assert.equal(status, 0);
    assert.deepEqual(ran.toSorted(), expected);
    assert.equal(stdout, '');
  });
}

test('a Write runs the same checkers as an Edit', (t) => {
  const w = worktree();
  t.after(w.cleanup);
  assert.deepEqual(w.edit('docs/tasks/iteration-3/04-thing.md', 'Write').ran.toSorted(), ['check-markdown-links', 'check-tasks']);
});

test("a failing checker's command and output reach the agent, and the user gets one line", (t) => {
  const w = worktree();
  t.after(w.cleanup);
  w.fail('check-tasks');
  const { status, stdout, ran } = w.edit('docs/tasks/iteration-3/04-thing.md');
  assert.equal(status, 0, 'it warns and never blocks');
  assert.deepEqual(ran.toSorted(), ['check-markdown-links', 'check-tasks']);
  const output = JSON.parse(stdout);
  assert.equal(output.hookSpecificOutput.hookEventName, 'PostToolUse');
  const context = output.hookSpecificOutput.additionalContext;
  assert.match(context, /docs\/tasks\/iteration-3\/04-thing\.md/);
  assert.match(context, /node scripts\/check-tasks\.mjs\n.*check-tasks: broken by the edit/s);
  assert.match(context, /fix/i);
  assert.doesNotMatch(context, /check-markdown-links/, 'a passing checker says nothing');
  assert.equal(output.decision, undefined);
  assert.match(output.systemMessage, /check-tasks/);
  assert.doesNotMatch(output.systemMessage, /\n/);
});

test("a failing ESLint run reports the linter's output", (t) => {
  const w = worktree();
  t.after(w.cleanup);
  w.fail('eslint');
  const output = JSON.parse(w.edit('ui/osaan-ui/src/app/page.tsx').stdout);
  assert.match(output.hookSpecificOutput.additionalContext, /eslint .*src\/app\/page\.tsx\n.*'x' is defined but never used/s);
});

test('an edit outside the worktree runs nothing', (t) => {
  const w = worktree();
  const other = realpathSync(mkdtempSync(join(tmpdir(), 'other-worktree-')));
  t.after(() => { w.cleanup(); rmSync(other, { recursive: true, force: true }); });
  for (const name of CHECKERS) w.fail(name);
  const elsewhere = w.run({ tool_name: 'Edit', cwd: w.root, tool_input: { file_path: join(other, 'docs', 'tasks', 'iteration-1.md') } });
  assert.deepEqual(elsewhere.ran, []);
  assert.equal(elsewhere.stdout, '');
});

test('an edit in a worktree nested under this one runs nothing', (t) => {
  const w = worktree();
  t.after(w.cleanup);
  const nested = join(w.root, '.claude', 'worktrees', 'other');
  mkdirSync(nested, { recursive: true });
  writeFileSync(join(nested, '.git'), 'gitdir: elsewhere\n');
  const { ran, stdout } = w.edit('.claude/worktrees/other/docs/tasks/iteration-1.md');
  assert.deepEqual(ran, []);
  assert.equal(stdout, '');
});

test('a payload with no file path runs nothing', (t) => {
  const w = worktree();
  t.after(w.cleanup);
  for (const payload of [{ tool_name: 'Edit', tool_input: {} }, {}, 'not json']) {
    const { status, ran, stdout } = w.run(payload);
    assert.equal(status, 0);
    assert.deepEqual(ran, []);
    assert.equal(stdout, '');
  }
});
