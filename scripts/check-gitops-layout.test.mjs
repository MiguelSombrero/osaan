import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findProblems } from './check-gitops-layout.mjs';

const application = (project) => `apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: demo
spec:
${project ? `  project: ${project}\n` : ''}  source:
    repoURL: https://example.test/repo.git
`;
const appProject = (name) => `apiVersion: argoproj.io/v1alpha1
kind: AppProject
metadata:
  name: ${name}
  namespace: argocd
spec:
  sourceRepos: []
`;
const applicationSet = (project) => `apiVersion: argoproj.io/v1alpha1
kind: ApplicationSet
metadata:
  name: demo-set
spec:
  template:
    spec:
      project: ${project}
`;

const GOOD = {
  'argocd/app-of-apps.yaml': application('platform'),
  'argocd/projects/platform.yaml': appProject('platform'),
  'argocd/projects/osaan.yaml': appProject('osaan'),
  'argocd/apps/demo.yaml': applicationSet('osaan'),
  'charts/osaan-ui/values.yaml': 'name: ""\n',
  'charts/osaan-ui/templates/deployment.yaml': 'apiVersion: apps/v1\nkind: Deployment\n',
  'environments/osaan-dev/values/osaan-ui.yaml': 'name: osaan-ui\n',
  'environments/osaan-dev/platform/postgres.yaml': 'apiVersion: postgresql.cnpg.io/v1\nkind: Cluster\n',
};
const problems = (files) => findProblems(Object.keys(files), (f) => files[f]);

test('the declared layout has no problems', () => {
  assert.deepEqual(problems(GOOD), []);
});

test('an ArgoCD resource outside argocd/ is a problem, whatever its kind', () => {
  for (const [file, content] of Object.entries({
    'environments/osaan-dev/platform/app.yaml': application('platform'),
    'environments/osaan-dev/platform/project.yaml': appProject('platform'),
    'environments/osaan-dev/image-updater.yaml': 'apiVersion: argocd-image-updater.argoproj.io/v1alpha1\nkind: ImageUpdater\n',
    'charts/osaan-ui/templates/app.yaml': application('osaan'),
  })) {
    const found = problems({ ...GOOD, [file]: content });
    assert.equal(found.length, 1, file);
    assert.match(found[0], new RegExp(`^${file}: .* ArgoCD resource`));
  }
});

test('one ArgoCD resource among other documents in a file outside argocd/ is found', () => {
  const mixed = `apiVersion: v1\nkind: ConfigMap\n---\n${application('platform')}`;
  assert.equal(problems({ ...GOOD, 'environments/osaan-dev/platform/mixed.yaml': mixed }).length, 1);
});

test('an Application or ApplicationSet on the default project, or on none, is a problem', () => {
  assert.match(problems({ ...GOOD, 'argocd/apps/demo.yaml': application('default') })[0], /default AppProject/);
  assert.match(problems({ ...GOOD, 'argocd/apps/demo.yaml': applicationSet('default') })[0], /default AppProject/);
  assert.match(problems({ ...GOOD, 'argocd/apps/demo.yaml': application(null) })[0], /names no project/);
});

test('a project that argocd/projects does not declare is a problem', () => {
  assert.match(problems({ ...GOOD, 'argocd/apps/demo.yaml': application('other') })[0], /AppProject other is not declared/);
});

test('a values file under charts/ is a problem, the chart defaults are not', () => {
  for (const file of [
    'charts/osaan-ui/values/osaan-ui.yaml',
    'charts/osaan-microservice/values/employee-service.yaml',
    'charts/osaan-ui/values-dev.yaml',
    'charts/osaan-ui/values.prod.yml',
  ]) {
    const found = problems({ ...GOOD, [file]: 'name: x\n' });
    assert.equal(found.length, 1, file);
    assert.match(found[0], new RegExp(`^${file}: a chart holds only the defaults`));
  }
});

test('anything left under manifests/ is a problem', () => {
  assert.match(problems({ ...GOOD, 'manifests/platform/postgres.yaml': 'kind: X\n' })[0], /^manifests\/ is gone but still holds manifests\/platform\/postgres\.yaml/);
});

test('the default project is found in flow style and in an ApplicationSet template', () => {
  const flow = '{apiVersion: argoproj.io/v1alpha1, kind: Application, metadata: {name: demo}, spec: {project: default}}\n';
  assert.match(problems({ ...GOOD, 'argocd/apps/demo.yaml': flow })[0], /default AppProject/);
  const noTemplateProject = applicationSet('osaan').replace('project: osaan', 'source: {}');
  assert.match(problems({ ...GOOD, 'argocd/apps/demo.yaml': noTemplateProject })[0], /demo-set names no project/);
});

test('a project key inside Helm values is not the Application\'s project', () => {
  const values = '    helm:\n      values: |\n        kiali:\n          project: other\n      valuesObject:\n        project: other\n';
  assert.deepEqual(problems({ ...GOOD, 'argocd/apps/demo.yaml': application('osaan') + values }), []);
  assert.match(problems({ ...GOOD, 'argocd/apps/demo.yaml': application(null) + values })[0], /names no project/);
});

test('a chart template with Helm actions is read, and a file that is not YAML is a problem', () => {
  const templated = `{{- if .Values.enabled }}\n${application('osaan')}{{- end }}\n`;
  assert.match(problems({ ...GOOD, 'charts/osaan-ui/templates/app.yaml': templated })[0], /Application is an ArgoCD resource/);
  assert.match(problems({ ...GOOD, 'argocd/apps/demo.yaml': 'a: [\n' })[0], /^argocd\/apps\/demo\.yaml: cannot be read as YAML/);
});
