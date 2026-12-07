#!/usr/bin/env node
// Keeps the GitOps layout: the reusable charts hold no environment values,
// every ArgoCD resource lives under argocd/, and no Application or
// ApplicationSet uses the `default` AppProject.
//
// Usage: node scripts/check-gitops-layout.mjs
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const YAML = /\.(ya?ml)(\.example)?$/;

const documents = (content) => content.split(/^---[ \t]*$/m);
const metadataName = (doc) => doc.match(/^ {2}name:[ \t]*(\S+)/m)?.[1];
const field = (doc, name) => doc.match(new RegExp(`^${name}:[ \\t]*["']?([^\\s"'#]+)`, 'm'))?.[1];

// `files` are repository paths, `read` returns a file's text.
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
    for (const doc of documents(read(file))) {
      const group = field(doc, 'apiVersion')?.split('/')[0];
      if (group !== 'argoproj.io' && !group?.endsWith('.argoproj.io')) continue;
      const kind = field(doc, 'kind');
      if (!file.startsWith('argocd/')) {
        problems.push(`${file}: ${kind} is an ArgoCD resource; every one lives under argocd/`);
        continue;
      }
      if (kind === 'AppProject') declaredProjects.add(metadataName(doc));
      if (kind === 'Application' || kind === 'ApplicationSet') {
        const projects = [...doc.matchAll(/^[ \t]+project:[ \t]*["']?([^\s"'#]+)/gm)].map((m) => m[1]);
        if (projects.length === 0) problems.push(`${file}: ${metadataName(doc)} names no project, so it uses default`);
        for (const project of projects) usedProjects.push({ file, project });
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

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const problems = findProblems(repositoryFiles(), (file) => readFileSync(join(ROOT, file), 'utf8'));
  for (const problem of problems) console.error(problem);
  if (problems.length > 0) {
    console.error(`\ngitops layout: ${problems.length} problem(s)`);
    process.exit(1);
  }
  console.log('gitops layout: ok');
}
