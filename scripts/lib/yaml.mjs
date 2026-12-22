import { parseAllDocuments } from 'yaml';

// A Helm template is YAML once its actions are gone.
const helmless = (content) =>
  content.replace(/^[ \t]*(?:\{\{(?:(?!\{\{)[\s\S])*?\}\}[ \t]*)+\n/gm, '').replace(/\{\{[\s\S]*?\}\}/g, 'TEMPLATED');

export function documentsOf(text) {
  return [...parseAllDocuments(text, { merge: true })].map((document) => {
    if (document.errors.length > 0) throw document.errors[0];
    return document.toJS();
  });
}

export const documentsOfFile = (file, content) =>
  documentsOf(/(^|\/)templates\//.test(file) ? helmless(content) : content);
