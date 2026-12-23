import { readFileSync } from 'node:fs';
import { parseAllDocuments } from 'yaml';

// As Kubernetes, Helm and ArgoCD read it: YAML 1.1, where `defaultMode: 0555` is octal and a
// workflow's key `on` is `true`, but with dates and times such as 12:30 left as text.
const KUBERNETES = {
  version: '1.1',
  customTags: (tags) => tags.filter(({ format, tag }) => format !== 'TIME' && tag !== 'tag:yaml.org,2002:timestamp'),
};

// A Helm template is YAML once its actions are gone.
const helmless = (content) =>
  content.replace(/^[ \t]*(?:\{\{(?:(?!\{\{)[\s\S])*?\}\}[ \t]*)+\n/gm, '').replace(/\{\{[\s\S]*?\}\}/g, 'TEMPLATED');

export function documentsOf(text) {
  return [...parseAllDocuments(text, KUBERNETES)].map((document) => {
    if (document.errors.length > 0) throw document.errors[0];
    return document.toJS();
  });
}

export const documentsOfFile = (file, content) =>
  documentsOf(/(^|\/)templates\//.test(file) ? helmless(content) : content);

// The Kubernetes objects of a manifest.
export const parseManifests = (text) => documentsOf(text).filter((document) => document?.kind);

// The first document, or an empty map.
export const parseYaml = (text) => documentsOf(text)[0] ?? {};

export const readYaml = (file) => parseYaml(readFileSync(file, 'utf8'));

// Without the documents that hold only comments.
export const readYamlDocuments = (file) => documentsOf(readFileSync(file, 'utf8')).filter((document) => document !== null);
