import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEPLOYED_APP_NAMES } from '../apps.mjs';
import { IMAGES_BRANCH } from '../record-image-tags.mjs';
import { RELEASE_FILE, parseRelease } from '../release.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

// Staging has no release.yaml until the first promotion, and dev can have an app
// no release has yet. Those count as if they ran, so the budget never forgets
// them; a release changes no request.
export function plannedRelease(root = ROOT) {
  const placeholders = Object.fromEntries(DEPLOYED_APP_NAMES.map((name) => [name, `sha256:${'0'.repeat(64)}`]));
  const file = join(root, RELEASE_FILE);
  if (!existsSync(file)) return { version: 'v0.0.0', digests: placeholders };
  const { version, digests } = parseRelease(readFileSync(file, 'utf8'));
  return { version, digests: { ...placeholders, ...digests } };
}

// An image tag changes no request, so what no generator gives renders as a placeholder.
export function expandTemplate(value, params) {
  if (typeof value === 'string') {
    return value
      .replace(/\{\{\s*if index\s+\.(\w+)\s+\.(\w+)\s*\}\}(.*?)\{\{\s*else\s*\}\}(.*?)\{\{\s*end\s*\}\}/g,
        (_, map, key, yes, no) => (params[map]?.[params[key]] ? yes : no))
      .replace(/\{\{\s*index\s+\.(\w+)\s+\.(\w+)\s*\}\}/g, (_, map, key) => params[map]?.[params[key]] ?? 'placeholder')
      .replace(/\{\{\s*\.(\w+)\s*\}\}/g, (_, key) => {
        if (!(key in params)) throw new Error(`ApplicationSet template uses {{.${key}}}, which no generator gives`);
        return params[key];
      })
      .replace(/\{\{[^}]*\}\}/, (expr) => { throw new Error(`ApplicationSet template uses ${expr}, which scripts/lib/applications.mjs does not expand`); });
  }
  if (Array.isArray(value)) return value.map((v) => expandTemplate(v, params));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, expandTemplate(v, params)]));
  return value;
}

// The chart of a release's tag renders from the working tree, so its files are read there too.
function readWorkingTree(revision, path) {
  if (revision === IMAGES_BRANCH) {
    // Budget all enabled workloads, even while their first image is being published.
    return { images: Object.fromEntries(DEPLOYED_APP_NAMES.map((app) => [app, 'placeholder'])) };
  }
  return path === RELEASE_FILE ? plannedRelease() : JSON.parse(readFileSync(join(ROOT, path), 'utf8'));
}

function generate(generator, read) {
  const { selector, ...kinds } = generator;
  const params = parameters(kinds, read);
  if (!selector) return params;
  const labels = Object.entries(selector.matchLabels ?? {});
  const expressions = selector.matchExpressions ?? [];
  if (expressions.some(({ operator }) => operator !== 'DoesNotExist')) {
    throw new Error('scripts/lib/applications.mjs supports only DoesNotExist ApplicationSet matchExpressions');
  }
  return params.filter((p) => labels.every(([key, value]) => p[key] === value)
    && expressions.every(({ key }) => !Object.hasOwn(p, key)));
}

function parameters(generator, read) {
  if (generator.list) {
    const { elements = [], elementsYaml } = generator.list;
    return elementsYaml ? [...elements, ...JSON.parse(elementsYaml)] : elements;
  }
  if (generator.git) {
    const { revision, files } = generator.git;
    return files.flatMap(({ path }) => [read(revision, path)].flat());
  }
  if (generator.matrix) {
    // As Argo CD does: the second generator is rendered with each of the first's parameters.
    const [first, second] = generator.matrix.generators;
    return generate(first, read).flatMap((a) => generate(expandTemplate(second, a), read).map((b) => ({ ...a, ...b })));
  }
  throw new Error(`ApplicationSet generator ${Object.keys(generator).join(', ')} is not supported by scripts/lib/applications.mjs`);
}

export function applicationsIn(documents, { read = readWorkingTree } = {}) {
  const apps = [];
  for (const doc of documents) {
    if (doc.kind === 'Application') apps.push(doc);
    if (doc.kind === 'ApplicationSet') {
      const params = doc.spec.generators.flatMap((generator) => generate(generator, read));
      for (const p of params) apps.push(expandTemplate(doc.spec.template, p));
    }
  }
  return apps;
}
