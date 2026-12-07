// The app registry, apps.json: every Osaan app once, with what is the same in
// every environment. The ApplicationSets read the file with ArgoCD's git file
// generator, and the scripts and build.yml read it through this module. To add
// an app: its entry here, its source and Dockerfile, and its values in
// environments/<env>/values/<name>.yaml.
//
//   name        the ArgoCD Application and the app's key in images.yaml
//   kind        service (Spring Boot, built with Maven) or ui
//   source      the app's directory, which is also its Docker build context
//   dockerfile  the image definition
//   image       the Docker Hub repository, without the user
//   defaults    environments/<env>/app-defaults/<defaults>.yaml
//   npmTest     for a ui: whether CI runs `npm test` before publishing it
//   workflows   the Testkube workflows that exercise the app
import { readFileSync } from 'node:fs';

export const REGISTRY_FILE = 'apps.json';
export const APPS = JSON.parse(readFileSync(new URL(`../${REGISTRY_FILE}`, import.meta.url), 'utf8'));
export const APP_NAMES = APPS.map((app) => app.name);
export const SERVICE_APPS = APPS.filter((app) => app.kind === 'service');
export const WORKFLOWS = [...new Set(APPS.flatMap((app) => app.workflows))];

export function appNamed(name) {
  const app = APPS.find((candidate) => candidate.name === name);
  if (!app) throw new Error(`${REGISTRY_FILE} lists no app "${name}"`);
  return app;
}

// What every service is built from besides its own source.
export const MAVEN_SHARED_PATHS = [
  'microservices/osaan-core/',
  'microservices/pom.xml',
  'microservices/mvnw',
  'microservices/mvnw.cmd',
  'microservices/.mvn/',
];

// What goes into an app's image, as git pathspecs.
export const sourcePaths = (app) =>
  app.kind === 'service' ? [`${app.source}/`, app.dockerfile, ...MAVEN_SHARED_PATHS] : [`${app.source}/`];
