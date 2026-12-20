// apps.json fields. A deployed app also needs environments/<env>/values/<name>.yaml.
//   name        the ArgoCD Application and the app's key in images.yaml
//   kind        service (Spring Boot, built with Maven) or ui
//   source      the app's directory, which is also its Docker build context
//   dockerfile  the image definition
//   image       the Docker Hub repository, without the user
//   defaults    environments/<env>/app-defaults/<defaults>.yaml
//   npmTest     for a ui: whether CI runs `npm test` before publishing it
//   workflows   the Testkube workflows that exercise the deployed app
//   buildOnly   present only while building ahead of the first deployment
import { readFileSync } from 'node:fs';

export const REGISTRY_FILE = 'apps.json';
export const APPS = JSON.parse(readFileSync(new URL(`../${REGISTRY_FILE}`, import.meta.url), 'utf8'));
export const APP_NAMES = APPS.map((app) => app.name);
export const SERVICE_APPS = APPS.filter((app) => app.kind === 'service');
export const deployedApps = (apps) => apps.filter((app) => !Object.hasOwn(app, 'buildOnly'));
export const DEPLOYED_APPS = deployedApps(APPS);
export const DEPLOYED_APP_NAMES = DEPLOYED_APPS.map((app) => app.name);
export const DEPLOYED_SERVICE_APPS = deployedApps(SERVICE_APPS);
export const WORKFLOWS = [...new Set(DEPLOYED_APPS.flatMap((app) => app.workflows))];

export function appNamed(name) {
  const app = APPS.find((candidate) => candidate.name === name);
  if (!app) throw new Error(`${REGISTRY_FILE} lists no app "${name}"`);
  return app;
}

export const MAVEN_SHARED_PATHS = [
  'microservices/osaan-core/',
  'microservices/pom.xml',
  'microservices/mvnw',
  'microservices/mvnw.cmd',
  'microservices/.mvn/',
];

export const sourcePaths = (app) =>
  app.kind === 'service' ? [`${app.source}/`, app.dockerfile, ...MAVEN_SHARED_PATHS] : [`${app.source}/`];
