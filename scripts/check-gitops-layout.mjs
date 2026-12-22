#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMainScript } from './lib/main-script.mjs';
import { documentsOfFile } from './lib/yaml.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const YAML = /\.(ya?ml)(\.example)?$/;

const PROJECT_OF = {
  Application: (resource) => resource.spec?.project,
  ApplicationSet: (resource) => resource.spec?.template?.spec?.project,
};

export function findProblems(files, read) {
  const problems = [];

  const leftover = files.filter((f) => f.startsWith('manifests/'));
  if (leftover.length > 0) {
    problems.push(`manifests/ is gone but still holds ${leftover.join(', ')}; environment files live under environments/<env>/, ArgoCD resources under argocd/`);
  }

  // A chart carries one values.yaml of defaults; an environment's values live under environments/.
  for (const file of files.filter((f) => f.startsWith('charts/'))) {
    const name = file.split('/').pop();
    const defaults = /^charts\/[^/]+\/values\.yaml$/.test(file);
    if (!defaults && (/^values.*\.ya?ml$/.test(name) || /^charts\/[^/]+\/values\//.test(file))) {
      problems.push(`${file}: a chart holds only the defaults in its values.yaml; put environment values under environments/<env>/values/`);
    }
  }

  const declaredProjects = new Set();
  const usedProjects = [];
  for (const file of files.filter((f) => YAML.test(f))) {
    let resources;
    try {
      resources = documentsOfFile(file, read(file));
    } catch (error) {
      problems.push(`${file}: cannot be read as YAML, so its layout cannot be checked: ${error.message.split('\n')[0]}`);
      continue;
    }
    for (const resource of resources) {
      const group = String(resource?.apiVersion ?? '').split('/')[0];
      if (group !== 'argoproj.io' && !group.endsWith('.argoproj.io')) continue;
      const { kind } = resource;
      const name = resource.metadata?.name;
      if (!file.startsWith('argocd/')) {
        problems.push(`${file}: ${kind} is an ArgoCD resource; every one lives under argocd/`);
        continue;
      }
      if (kind === 'AppProject') declaredProjects.add(name);
      if (Object.hasOwn(PROJECT_OF, kind)) {
        const project = PROJECT_OF[kind](resource);
        if (project) usedProjects.push({ file, project });
        else problems.push(`${file}: ${name} names no project, so it uses default`);
      }
    }
  }
  for (const { file, project } of usedProjects) {
    if (project === 'default') problems.push(`${file}: uses the default AppProject; use platform or osaan`);
    else if (!declaredProjects.has(project)) problems.push(`${file}: AppProject ${project} is not declared under argocd/projects/`);
  }
  return problems;
}

function repositoryFiles() {
  const list = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' });
  return list.split('\n').filter((f) => f && existsSync(join(ROOT, f)));
}

if (isMainScript(import.meta.url)) {
  const problems = findProblems(repositoryFiles(), (file) => readFileSync(join(ROOT, file), 'utf8'));
  for (const problem of problems) console.error(problem);
  if (problems.length > 0) {
    console.error(`\ngitops layout: ${problems.length} problem(s)`);
    process.exit(1);
  }
  console.log('gitops layout: ok');
}
