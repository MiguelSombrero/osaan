import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { parseManifests } from './yaml.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

const chartCache = () => process.env.OSAAN_CHART_CACHE ?? join(process.env.XDG_CACHE_HOME ?? join(homedir(), '.cache'), 'osaan-charts');

const execute = promisify(execFile);
const run = async (cmd, args) => (await execute(cmd, args, { maxBuffer: 512 * 1024 ** 2 })).stdout;

export async function chartDirectory({ repoURL, chart, targetRevision }, cache = chartCache()) {
  if (!/^https?:\/\//.test(repoURL)) throw new Error(`${chart}: only HTTP Helm repositories are supported, not ${repoURL}`);
  const slot = join(cache, `${chart}-${targetRevision}`);
  const chartYaml = join(slot, chart, 'Chart.yaml');
  if (!existsSync(chartYaml)) {
    mkdirSync(cache, { recursive: true });
    const staging = mkdtempSync(join(cache, '.pull-'));
    try {
      await run('helm', ['pull', chart, '--repo', repoURL, '--version', targetRevision, '--untar', '--untardir', staging]);
      renameSync(staging, slot);
    } catch (error) {
      // Test files run at once: another can have put the chart here meanwhile, and be rendering it.
      if (!existsSync(chartYaml)) throw new Error(`could not download ${chart} ${targetRevision} from ${repoURL}: ${error.stderr ?? error.message}`);
    } finally {
      rmSync(staging, { recursive: true, force: true });
    }
  }
  return join(slot, chart);
}

const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
  entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]);

// What ArgoCD would apply for an Application's source.
export async function renderSource(source, { namespace, name, root = ROOT, kube, cache } = {}) {
  const helmArgs = (releaseDir) => {
    const helm = source.helm ?? {};
    const args = ['template', helm.releaseName ?? name, releaseDir, '--namespace', namespace, ...(kube ? ['--kube-version', kube] : [])];
    const scratch = mkdtempSync(join(tmpdir(), 'osaan-render-values-'));
    for (const file of helm.valueFiles ?? []) args.push('-f', file.startsWith('/') ? join(root, file) : join(releaseDir, file));
    if (helm.values) {
      writeFileSync(join(scratch, 'values.yaml'), helm.values);
      args.push('-f', join(scratch, 'values.yaml'));
    }
    if (helm.valuesObject) {
      writeFileSync(join(scratch, 'values-object.yaml'), JSON.stringify(helm.valuesObject));
      args.push('-f', join(scratch, 'values-object.yaml'));
    }
    for (const { name: key, value, forceString } of helm.parameters ?? []) args.push(forceString ? '--set-string' : '--set', `${key}=${value}`);
    return { args, scratch };
  };
  const helmTemplate = async (releaseDir) => {
    const { args, scratch } = helmArgs(releaseDir);
    try {
      return parseManifests(await run('helm', args));
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  };

  if (source.chart) return helmTemplate(await chartDirectory(source, cache));

  const thisRepository = /github\.com\/MiguelSombrero\/osaan(\.git)?$/.test(source.repoURL);
  if (!thisRepository) throw new Error(`${name}: ${source.repoURL} is not this repository; list the Application in NO_PODS if it has no pods`);
  const dir = join(root, source.path);
  if (existsSync(join(dir, 'Chart.yaml'))) return helmTemplate(dir);
  if (existsSync(join(dir, 'kustomization.yaml'))) return kustomize(dir, cache);
  const exclude = source.directory?.exclude;
  return walk(dir)
    .filter((file) => /\.(ya?ml)$/.test(file) && (source.directory?.recurse || dirname(file) === dir) && relative(dir, file) !== exclude)
    .flatMap((file) => parseManifests(readFileSync(file, 'utf8')));
}

// Remote resources are pinned by version, so the directory's content is the cache key.
async function kustomize(dir, cache = chartCache()) {
  if (/^\s*-\s*ksops-generator\.yaml\s*$/m.test(readFileSync(join(dir, 'kustomization.yaml'), 'utf8'))) return kustomizeWithoutKsops(dir, cache);
  const files = walk(dir).sort();
  const text = files.map((file) => readFileSync(file, 'utf8')).join('\n');
  if (!/^\s*-?\s*https?:\/\//m.test(text)) return parseManifests(await run('kubectl', ['kustomize', dir]));
  const key = createHash('sha256').update(files.map((file) => `${relative(dir, file)}\n${readFileSync(file, 'utf8')}`).join('\n')).digest('hex').slice(0, 16);
  const cached = join(cache, `kustomize-${key}.yaml`);
  if (!existsSync(cached)) {
    mkdirSync(cache, { recursive: true });
    writeFileSync(cached, await run('kubectl', ['kustomize', dir]));
  }
  return parseManifests(readFileSync(cached, 'utf8'));
}

// kubectl cannot run KSOPS, and the Secrets it makes hold no pods.
async function kustomizeWithoutKsops(dir, cache) {
  const scratch = mkdtempSync(join(tmpdir(), 'osaan-render-ksops-'));
  try {
    cpSync(dir, scratch, { recursive: true });
    const file = join(scratch, 'kustomization.yaml');
    writeFileSync(file, readFileSync(file, 'utf8').replace(/^generators:\n(?:\s+-.*\n?)+/m, ''));
    return await kustomize(scratch, cache);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}
