// A throwaway checkout of the scripts, with stand-ins for the tools they run, for the lock
// tests: real child processes, no real build and no cluster. Fixtures that share a `home`
// share the locks, as two worktrees of one machine do. LOCK_SOURCE_ROOT points at another
// checkout of the scripts, to run the same tests against code without the locks.
import { spawn, execFileSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const STUB = join(HERE, 'lock-stub.mjs');
const SOURCE = process.env.LOCK_SOURCE_ROOT ?? join(HERE, '..', '..');

const shim = (path, tool) => {
  writeFileSync(path, `#!/bin/sh\nexec "${process.execPath}" "${STUB}" ${tool} "$@"\n`);
  chmodSync(path, 0o755);
};

// `without` names tools the checkout does not have: its PATH then holds only the stand-ins and
// the system tools the scripts themselves run.
export function createFixture({ home, without = [] } = {}) {
  const base = mkdtempSync(join(tmpdir(), 'lock-fixture-'));
  const root = join(base, 'checkout');
  const stubs = join(base, 'stubs');
  const bin = join(base, 'bin');
  const homeDir = home ?? join(base, 'home');
  for (const dir of [root, stubs, bin, homeDir]) mkdirSync(dir, { recursive: true });

  cpSync(join(SOURCE, 'scripts'), join(root, 'scripts'), {
    recursive: true,
    // Newer than its install, the lockfile would start an npm ci.
    preserveTimestamps: true,
    filter: (path) => !/node_modules|test-support|hooks|\.test\.mjs$/.test(path),
  });
  symlinkSync(join(SOURCE, 'scripts', 'node_modules'), join(root, 'scripts', 'node_modules'));
  for (const file of ['apps.json', 'Makefile', 'setup-cluster.sh']) cpSync(join(SOURCE, file), join(root, file));
  mkdirSync(join(root, 'microservices'));
  // The versions the prerequisite check reads.
  writeFileSync(join(root, '.node-version'), '26\n');
  writeFileSync(join(root, 'microservices', 'pom.xml'), '<project><properties><java.version>25</java.version></properties></project>');
  shim(join(root, 'microservices', 'mvnw'), 'mvnw');
  for (const [path, text] of [
    ['argocd/app-of-apps.yaml', 'kind: Application\n'],
    ['argocd/apps/a.yaml', 'kind: ApplicationSet\n'],
    ['environments/osaan-dev/testkube/t.yaml', 'kind: TestTrigger\n'],
  ]) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  for (const tool of ['kubectl', 'docker', 'k3d', 'helm', 'testkube', 'java', 'istioctl']) if (!without.includes(tool)) shim(join(bin, tool), tool);
  if (without.length > 0) {
    for (const tool of ['git', 'ps', 'sh']) symlinkSync(execFileSync('which', [tool], { encoding: 'utf8' }).trim(), join(bin, tool));
  }

  const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: root, stdio: 'ignore' });
  git('init', '-b', 'fixture/branch');
  git('add', '-A');
  git('commit', '-m', 'fixture');
  git('update-ref', 'refs/remotes/origin/dev', 'HEAD');

  const runs = [];
  const env = (tag, hold, extra = {}) => ({
    ...process.env,
    // The prerequisite check does not run in CI, and these tests exercise it.
    CI: '',
    // Maven would use it; the prerequisite check does too.
    JAVA_HOME: '',
    HOME: homeDir,
    PATH: without.length > 0 ? bin : `${bin}${delimiter}${process.env.PATH}`,
    STUB_DIR: stubs,
    STUB_TAG: tag,
    STUB_HOLD: hold ?? '',
    ...extra,
  });
  const log = () => (existsSync(join(stubs, 'calls.log')) ? readFileSync(join(stubs, 'calls.log'), 'utf8').split('\n').filter(Boolean) : []);

  return {
    root,
    home: homeDir,
    jar: join(root, 'microservices', 'target', 'service.jar'),
    locks: join(homeDir, '.osaan', 'locks'),
    // The trial log's lines, parsed.
    trials: () => {
      const file = join(homeDir, '.osaan', 'trial-log', 'trials.log');
      return existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
    },
    // The stub's calls made for `tag`.
    calls: (tag) => log().filter((line) => line.startsWith(`${tag} `)),

    // Starts a command in the checkout. `done` resolves with its exit code and output.
    start(tag, [cmd, ...args], { hold, env: extra } = {}) {
      const child = spawn(cmd, args, { cwd: root, env: env(tag, hold, extra), detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
      let output = '';
      child.stdout.on('data', (d) => (output += d));
      child.stderr.on('data', (d) => (output += d));
      const done = new Promise((resolve) => child.on('close', (code, signal) => resolve({ code, signal, output })));
      runs.push(done);
      return { child, done };
    },

    // Ctrl-C: the signal reaches the command and the tool it is running.
    interrupt: ({ child }) => process.kill(-child.pid, 'SIGINT'),

    // Waits until a held command reached its stop, then returns.
    async reached(name) {
      for (let i = 0; i < 800; i++) {
        if (existsSync(join(stubs, `held-${name}`))) return;
        await sleep(25);
      }
      throw new Error(`nothing reached ${name}`);
    },
    release(name) {
      writeFileSync(join(stubs, `release-${name}`), '');
    },
    // Lets every command still held finish before the checkout goes.
    async dispose() {
      for (const name of ['mvnw', 'import', 'restore']) writeFileSync(join(stubs, `release-${name}`), '');
      await Promise.all(runs);
      rmSync(base, { recursive: true, force: true });
    },
  };
}
