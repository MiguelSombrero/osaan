#!/usr/bin/env node
// Keeps secrets out of git in the clear: a Kubernetes Secret with data may
// only be committed SOPS-encrypted, apart from the template that says how to
// write one, every encrypted secret file must be listed by a KSOPS
// generator, or ArgoCD never applies it, and the cluster's Keycloak realm and
// manifests hold no client secret or admin password: the realm names an
// environment variable, the manifests read a Secret. (The Compose realm in
// keycloak/realms/ is a local fixture with documented development secrets;
// only files under environments/ are checked.)
//
// Usage: node scripts/check-secrets.mjs
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseAllDocuments } from 'yaml';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const YAML = /\.(ya?ml)(\.example)?$/;
const TEMPLATE = 'secrets-template.yaml.example';
const ENCRYPTED_FILE = /\.enc\.ya?ml$/;

// A Helm template is YAML once its actions are gone: a line of actions only
// goes, and an action within a line becomes a word.
const helmless = (content) =>
  content.replace(/^[ \t]*(?:\{\{(?:(?!\{\{)[\s\S])*?\}\}[ \t]*)+\n/gm, '').replace(/\{\{[\s\S]*?\}\}/g, 'TEMPLATED');

// The documents of a YAML (or JSON) text as plain values; throws when it is not YAML.
function documentsOf(text) {
  return [...parseAllDocuments(text, { merge: true })].map((document) => {
    if (document.errors.length > 0) throw document.errors[0];
    return document.toJS();
  });
}

// Every map in a value, those written as YAML inside a string included, such as
// a realm held by a ConfigMap.
function* maps(value) {
  if (typeof value === 'string') {
    if (!value.includes('\n')) return;
    let documents;
    try {
      documents = documentsOf(value);
    } catch {
      return; // a script or other text
    }
    for (const document of documents) if (typeof document === 'object') yield* maps(document);
    return;
  }
  if (value === null || typeof value !== 'object') return;
  if (!Array.isArray(value)) yield value;
  for (const child of Object.values(value)) yield* maps(child);
}

// A client's `secret` in a realm file may only be a placeholder that
// keycloak-config-cli fills from an environment variable: $(env:NAME).
const PLACEHOLDER = /^\$\(env:[A-Z0-9_]+\)$/;
const ADMIN_PASSWORD = /^\w*(?:ADMIN|KEYCLOAK|BOOTSTRAP)\w*PASSWORD$/;

function keycloakProblems(file, documents) {
  const problems = [];
  for (const map of maps(documents)) {
    for (const client of Array.isArray(map.clients) ? map.clients : []) {
      if (client?.secret !== undefined && !PLACEHOLDER.test(client.secret)) {
        problems.push(`${file}: client ${client.clientId} has its secret in plain text; write $(env:NAME) and read the value from a SOPS secret`);
      }
    }
    if (ADMIN_PASSWORD.test(map.name) && map.value !== undefined) {
      problems.push(`${file}: ${map.name} has a literal value; read it from a SOPS secret with valueFrom.secretKeyRef`);
    }
  }
  return problems;
}

function secretProblems(file, secret) {
  const values = [...Object.entries(secret.data ?? {}), ...Object.entries(secret.stringData ?? {})];
  if (values.length === 0) return [];
  const found = `${file}: Secret ${secret.metadata?.name} has data that is not SOPS-encrypted`;
  if (!secret.sops) return [`${found}; encrypt it with sops (see the README) or leave the data out`];
  return values
    .filter(([, value]) => !String(value).startsWith('ENC['))
    .map(([key]) => `${found}: key ${key} is plain text`);
}

// `files` are repository paths, `read` returns a file's text.
export function findProblems(files, read) {
  const problems = [];
  const listed = new Set();
  const generators = [];

  for (const file of files) {
    const inEnvironment = file.startsWith('environments/') && /\.(ya?ml|json)$/.test(file);
    if (!YAML.test(file) && !inEnvironment) continue;
    let documents;
    try {
      const content = read(file);
      documents = documentsOf(/(^|\/)templates\//.test(file) ? helmless(content) : content);
    } catch (error) {
      problems.push(`${file}: cannot be read as YAML, so it cannot be checked for secrets: ${error.message.split('\n')[0]}`);
      continue;
    }
    if (inEnvironment) problems.push(...keycloakProblems(file, documents));
    if (!YAML.test(file)) continue;
    for (const document of documents) {
      if (document?.kind === 'ksops') generators.push({ file, entries: document.files ?? [] });
      if (document?.kind !== 'Secret' || document.apiVersion !== 'v1') continue;
      if (file.endsWith(`/${TEMPLATE}`) || file === TEMPLATE) continue;
      problems.push(...secretProblems(file, document));
    }
  }

  const present = new Set(files);
  for (const { file, entries } of generators) {
    for (const entry of entries) {
      const path = posix.normalize(posix.join(posix.dirname(file), entry));
      listed.add(path);
      if (!present.has(path)) problems.push(`${file}: lists ${entry}, which does not exist`);
    }
  }
  for (const file of files.filter((f) => ENCRYPTED_FILE.test(f))) {
    if (!listed.has(file)) problems.push(`${file}: no ksops generator lists it, so ArgoCD never applies it`);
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
    console.error(`\nsecrets: ${problems.length} problem(s)`);
    process.exit(1);
  }
  console.log('secrets: ok');
}
