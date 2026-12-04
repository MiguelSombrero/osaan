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

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const YAML = /\.(ya?ml)(\.example)?$/;
const TEMPLATE = 'secrets-template.yaml.example';
const ENCRYPTED_FILE = /\.enc\.ya?ml$/;

const documents = (content) => content.split(/^---[ \t]*$/m);
const field = (doc, name) => doc.match(new RegExp(`^${name}:[ \\t]*["']?([^\\s"'#]+)`, 'm'))?.[1];
const indentOf = (line) => line.match(/^[ \t]*/)[0].length;
const isContent = (line) => line.trim() !== '' && !line.trim().startsWith('#');

// The lines nested under a top-level key, or none when it has no nested lines.
function nested(doc, key) {
  const lines = doc.split('\n');
  const start = lines.findIndex((line) => line.startsWith(`${key}:`));
  if (start === -1) return [];
  const block = [];
  for (const line of lines.slice(start + 1)) {
    if (isContent(line) && indentOf(line) === 0) break;
    block.push(line);
  }
  return block.filter(isContent);
}

// The keys of a Secret's `data` and `stringData`, each with its value's text.
function secretValues(doc) {
  const values = [];
  for (const section of ['data', 'stringData']) {
    const block = nested(doc, section);
    if (block.length === 0) continue;
    const keyIndent = Math.min(...block.map(indentOf));
    let current;
    for (const line of block) {
      const key = indentOf(line) === keyIndent && line.match(/^\s*([^\s:#][^:]*):[ \t]*(.*)$/);
      if (key) values.push((current = { key: key[1], value: key[2] }));
      else if (current) current.value += ` ${line.trim()}`;
    }
  }
  return values;
}

// A client's `secret` in a realm file may only be a placeholder that
// keycloak-config-cli fills from an environment variable: $(env:NAME).
const PLACEHOLDER = /^["']?\$\(env:[A-Z0-9_]+\)["']?$/;
const ADMIN_PASSWORD = /^[ \t-]*name:[ \t]*["']?(\w*(?:ADMIN|KEYCLOAK|BOOTSTRAP)\w*PASSWORD)["']?[ \t]*\n[ \t]*value:/gm;

function keycloakProblems(file, content) {
  const problems = [];
  if (/^[ \t]*"?clients"?:/m.test(content)) {
    let client;
    for (const line of content.split('\n')) {
      const id = line.match(/^[ \t-]*"?clientId"?:[ \t]*["']?([^\s"',]+)/);
      if (id) client = id[1];
      const secret = client && line.match(/^[ \t-]*"?secret"?:[ \t]*(.*?),?[ \t]*$/);
      if (secret && !PLACEHOLDER.test(secret[1])) problems.push(`${file}: client ${client} has its secret in plain text; write $(env:NAME) and read the value from a SOPS secret`);
    }
  }
  for (const [, name] of content.matchAll(ADMIN_PASSWORD)) {
    problems.push(`${file}: ${name} has a literal value; read it from a SOPS secret with valueFrom.secretKeyRef`);
  }
  return problems;
}

// `files` are repository paths, `read` returns a file's text.
export function findProblems(files, read) {
  const problems = [];
  for (const file of files.filter((f) => f.startsWith('environments/') && /\.(ya?ml|json)$/.test(f))) {
    problems.push(...keycloakProblems(file, read(file)));
  }
  const listed = new Set();
  const generators = [];

  for (const file of files.filter((f) => YAML.test(f))) {
    for (const doc of documents(read(file))) {
      if (field(doc, 'kind') === 'ksops') generators.push({ file, doc });
      if (field(doc, 'kind') !== 'Secret' || field(doc, 'apiVersion') !== 'v1') continue;
      if (file.endsWith(`/${TEMPLATE}`) || file === TEMPLATE) continue;
      const values = secretValues(doc);
      if (values.length === 0) continue;
      const name = doc.match(/^ {2}name:[ \t]*(\S+)/m)?.[1];
      if (!/^sops:/m.test(doc)) {
        problems.push(`${file}: Secret ${name} has data that is not SOPS-encrypted; encrypt it with sops (see the README) or leave the data out`);
        continue;
      }
      for (const { key, value } of values) {
        if (!value.replace(/^["'|>-]+\s*/, '').startsWith('ENC[')) {
          problems.push(`${file}: Secret ${name} has data that is not SOPS-encrypted: key ${key} is plain text`);
        }
      }
    }
  }

  const present = new Set(files);
  for (const { file, doc } of generators) {
    for (const [, entry] of nested(doc, 'files').join('\n').matchAll(/^\s*-[ \t]*["']?([^\s"'#]+)/gm)) {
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
