// Which changed files mutation testing mutates: production code only, never
// tests, test support or generated code.

const JAVA_SOURCE = /^microservices\/([^/]+)\/src\/main\/java\/(.+)\.java$/;
const JAVA_NOT_A_CLASS = /(?:^|\/)(?:package-info|module-info)$/;
const GENERATED = /(?:^|\/)generated(?:\/|$)/;

// Where each UI's Vitest project lives; its code is under `src/`.
export const UI_PROJECTS = ['ui/osaan-ui', 'ui/osaan-admin-ui/frontend'];
const UI_CODE = /\.[cm]?[jt]sx?$/;
const UI_DECLARATION = /\.d\.[cm]?ts$/;
const UI_TEST = /(?:^|\/)(?:__tests__|test)\/|\.(?:test|spec)\.[cm]?[jt]sx?$|(?:^|\/)setupTests\.[jt]s$/;

function javaClass(file) {
  const match = JAVA_SOURCE.exec(file);
  if (!match || JAVA_NOT_A_CLASS.test(match[2]) || GENERATED.test(match[2])) return null;
  return { module: match[1], name: match[2].replaceAll('/', '.') };
}

function uiFile(file) {
  for (const project of UI_PROJECTS) {
    const prefix = `${project}/src/`;
    if (!file.startsWith(prefix)) continue;
    const path = file.slice(project.length + 1);
    const inside = file.slice(prefix.length);
    if (!UI_CODE.test(inside) || UI_DECLARATION.test(inside) || UI_TEST.test(inside) || GENERATED.test(inside)) return null;
    return { project, path };
  }
  return null;
}

const unique = (list) => [...new Set(list)].sort();

// `{ java: [{ module, classes }], ui: [{ project, files }] }`, each sorted,
// from repository-relative paths of files that still exist.
export function selectMutationScope(changedFiles) {
  const modules = new Map();
  const projects = new Map();
  for (const file of changedFiles) {
    const cls = javaClass(file);
    if (cls) modules.set(cls.module, [...(modules.get(cls.module) ?? []), cls.name]);
    const source = uiFile(file);
    if (source) projects.set(source.project, [...(projects.get(source.project) ?? []), source.path]);
  }
  return {
    java: [...modules].sort(([a], [b]) => a.localeCompare(b)).map(([module, classes]) => ({ module, classes: unique(classes) })),
    ui: UI_PROJECTS.filter((project) => projects.has(project)).map((project) => ({ project, files: unique(projects.get(project)) })),
  };
}
