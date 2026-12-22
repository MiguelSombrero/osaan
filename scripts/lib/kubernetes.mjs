import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { CONTEXT } from './cluster.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

export function sh(cmd, args, { input, capture = false, env, cwd = '.' } = {}) {
  if (!capture) console.log(`$ ${cwd === '.' ? '' : `cd ${cwd} && `}${[cmd, ...args].join(' ')}`);
  const result = spawnSync(cmd, args, {
    cwd: join(ROOT, cwd),
    input,
    env: env ? { ...process.env, ...env } : process.env,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    // Short captured commands get their own process group, so a second Ctrl-C
    // cannot kill the patches that restore auto-sync.
    detached: capture,
    stdio: [input === undefined ? 'inherit' : 'pipe', capture ? 'pipe' : 'inherit', capture ? 'pipe' : 'inherit'],
  });
  if (result.error) throw new Error(result.error.code === 'ENOENT' ? `${cmd} is not installed` : result.error.message);
  if (result.status !== 0) {
    const detail = capture && result.stderr ? `: ${result.stderr.trim()}` : '';
    const shown = args.filter((a, i) => a !== '--context' && args[i - 1] !== '--context').slice(0, 4);
    throw new Error(`${[cmd, ...shown].join(' ')} exited with ${result.status ?? result.signal}${detail}`);
  }
  return result.stdout;
}

export const kubectl = (args, options) => sh('kubectl', ['--context', CONTEXT, ...args], options);
export const getJson = (kind, name, namespace = 'argocd') =>
  JSON.parse(kubectl(['-n', namespace, 'get', kind, name, '-o', 'json'], { capture: true }));
export const patch = (kind, name, body, namespace = 'argocd') =>
  kubectl(['-n', namespace, 'patch', kind, name, '--type', 'merge', '-p', JSON.stringify(body)], { capture: true });

// kubectl prints one JSON object per document, concatenated.
export function parseJsonStream(text) {
  const objects = [];
  let depth = 0;
  let start = -1;
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      if (c === '\\') i++;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === '{') {
      if (depth++ === 0) start = i;
    } else if (c === '}' && --depth === 0) objects.push(JSON.parse(text.slice(start, i + 1)));
  }
  return objects.flatMap((o) => (o.kind === 'List' ? o.items : [o]));
}

// Objects without a namespace get `namespace`, as ArgoCD gives them the
// destination's; kubectl would say `default`.
export function toObjects(yaml, namespace) {
  return parseJsonStream(kubectl([...(namespace ? ['-n', namespace] : []), 'create', '--dry-run=client', '-o', 'json', '-f', '-'], { input: yaml, capture: true }));
}

// Pins Testkube's CLI to the cluster without changing the user's context.
export function pinnedKubeconfig() {
  let dir = null;
  return {
    path() {
      if (!dir) {
        dir = mkdtempSync(join(tmpdir(), 'cluster-verify-'));
        writeFileSync(join(dir, 'config'), kubectl(['config', 'view', '--minify', '--flatten'], { capture: true }), { mode: 0o600 });
      }
      return join(dir, 'config');
    },
    dispose() {
      if (dir) rmSync(dir, { recursive: true, force: true });
    },
  };
}

export async function waitFor(seconds, check, interval = 5000) {
  const deadline = Date.now() + seconds * 1000;
  for (;;) {
    const pending = check();
    if (pending === null) return;
    if (Date.now() > deadline) throw new Error(`timed out after ${seconds}s: ${pending}`);
    await sleep(interval);
  }
}
