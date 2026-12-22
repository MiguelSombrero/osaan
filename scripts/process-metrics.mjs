#!/usr/bin/env node
// Read-only. The baseline and window are defined in docs/tasks/iteration-10.md.
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TASK_FILE, metaValue, sectionsOf } from './check-tasks.mjs';
import { isMainScript } from './lib/main-script.mjs';

export const SINCE = '2026-11-27';
export const WINDOW_SIZE = 10;
export const REWORK_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;
// The iteration that measures the process; its own PRs are in no window.
const PROCESS_ITERATION = '10';

const LOCKFILE = /(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|[^/]+\.lock)$/;
const GENERATED = /(^|\/)generated\/|^microservices\/[^/]+\/openapi\/[^/]+\.json$/;
const isDoc = (path) => /\.md$/i.test(path) || path.startsWith('docs/');
// Lockfiles and generated code are no one's writing: left out of size and rework.
const isWritten = (path) => !LOCKFILE.test(path) && !GENERATED.test(path);
const isSource = (path) => isWritten(path) && !isDoc(path);

export function prsFromGraphql(nodes) {
  const byPerson = (author) => author?.__typename === 'User';
  return nodes.map((node) => {
    const reviews = node.reviews.nodes.filter((r) => byPerson(r.author));
    const threads = node.reviewThreads.nodes.filter((t) => byPerson(t.comments.nodes[0]?.author));
    return {
      number: node.number,
      branch: node.headRefName,
      createdAt: node.createdAt,
      mergedAt: node.mergedAt,
      mergeCommit: node.mergeCommit.oid,
      commits: node.commits.nodes.map(({ commit }) => ({
        oid: commit.oid,
        committedAt: commit.committedDate,
        merge: commit.parents.totalCount > 1,
      })),
      // A thread is one comment however many replies it has; a review counts
      // when it says something.
      reviewComments: threads.length + reviews.filter((r) => r.body.trim() !== '').length,
      changesRequested: reviews.filter((r) => r.state === 'CHANGES_REQUESTED').length,
    };
  });
}

export function failedRuns(pr, runs) {
  const oids = new Set(pr.commits.map((c) => c.oid));
  return runs.filter((r) => r.conclusion === 'failure' && oids.has(r.headSha)).length;
}

export function parseNumstat(text) {
  return text
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [added, deleted, path] = line.split('\t');
      // A binary file shows "-" for both.
      const lines = (Number(added) || 0) + (Number(deleted) || 0);
      return { path, lines };
    });
}

// Lines that differ only in status and checkboxes are the same line.
function withoutStatus(line) {
  return line
    .replace(/^(\s*- )\[[ xX]\]/, '$1[ ]')
    .replace(/^- \*\*Status:\*\* .*$/, '- **Status:**')
    .replace(/^(\|.*\| )[a-z-]+( \|)$/, '$1$2');
}

export function isStatusOnly(diff) {
  const removed = [];
  const added = [];
  for (const file of diff.split(/^diff --git /m).filter(Boolean)) {
    const path = file.match(/^a\/(\S+) b\//)?.[1];
    if (!path || !path.startsWith('docs/tasks/') || !path.endsWith('.md')) return false;
    for (const line of file.split('\n')) {
      if (line.startsWith('---') || line.startsWith('+++')) continue;
      if (line.startsWith('-')) removed.push(withoutStatus(line.slice(1)));
      else if (line.startsWith('+')) added.push(withoutStatus(line.slice(1)));
    }
  }
  return removed.sort().join('\n') === added.sort().join('\n');
}

function criteriaOf(text) {
  const section = sectionsOf(text).find((s) => s.name === 'Acceptance criteria')?.body ?? '';
  return section
    .split('\n')
    .map(withoutStatus)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Checkboxes and line wrapping do not count.
export function criteriaEdited(refinedText, mergedText) {
  return criteriaOf(refinedText) !== criteriaOf(mergedText);
}

export function reworkedAfterMerge(prs) {
  const sorted = [...prs].sort((a, b) => Date.parse(a.mergedAt) - Date.parse(b.mergedAt));
  const reworked = new Set();
  sorted.forEach((pr, i) => {
    const sources = new Set(pr.files.map((f) => f.path).filter(isSource));
    const until = Date.parse(pr.mergedAt) + REWORK_DAYS * DAY_MS;
    for (const later of sorted.slice(i + 1)) {
      if (Date.parse(later.mergedAt) > until) break;
      if (later.files.some((f) => sources.has(f.path))) {
        reworked.add(pr.number);
        break;
      }
    }
  });
  return reworked;
}

export const implementedTasks = (pr) =>
  pr.taskMoves.filter((m) => m.from !== m.to && ['in-progress', 'done'].includes(m.to)).map((m) => m.file);

// Refinement, close-out and maintenance PRs implement no task.
export function isProductTaskPr(pr) {
  const iteration = pr.branch.match(/^iteration-(\d+)\//)?.[1];
  if (!iteration || iteration === PROCESS_ITERATION) return false;
  return implementedTasks(pr).length > 0;
}

const changesJavaOrTypeScript = (pr) => pr.files.some((f) => isWritten(f.path) && /\.(java|tsx?)$/.test(f.path));
// By full merge commit: a betterment whose window docs/tasks/iteration-10.md narrows.
// 77169f13 is task 05, mutation testing, which has nothing to measure in other PRs.
const WINDOW_TAKES = { '77169f13221bb5e2d0175e1d603f35bed606ef4e': changesJavaOrTypeScript };

export function splitWindow(prs, cutoff, betterment) {
  const takes = WINDOW_TAKES[betterment] ?? (() => true);
  const tasks = prs.filter(isProductTaskPr).sort((a, b) => Date.parse(a.mergedAt) - Date.parse(b.mergedAt));
  const at = Date.parse(cutoff);
  return {
    baseline: tasks.filter((p) => Date.parse(p.mergedAt) < at),
    window: tasks.filter((p) => Date.parse(p.mergedAt) > at && takes(p)).slice(0, WINDOW_SIZE),
  };
}

function reRefinements(prs) {
  return prs
    .filter((p) => /^iteration-\d+\/refine-\d+/.test(p.branch))
    .flatMap((p) => p.taskMoves.filter((m) => m.to === 'refined').map((m) => ({ file: m.file, at: p.mergedAt })));
}

const median = (values) => {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};
const perPr = (prs, value) => {
  const total = prs.reduce((sum, p) => sum + value(p), 0);
  return `${prs.length ? (total / prs.length).toFixed(2) : '0.00'} (${total})`;
};
const share = (count, of) => `${of ? Math.round((100 * count) / of) : 0}% (${count}/${of})`;

// reworked and reRefined come from every PR: the later PR need not be in the set.
export function summarize(prs, { reworked, reRefined }) {
  const tasks = prs.filter(isProductTaskPr);
  const wasReRefined = (pr) =>
    implementedTasks(pr).some((file) => reRefined.some((r) => r.file === file && Date.parse(r.at) < Date.parse(pr.mergedAt)));
  const withEditedCriteria = tasks.filter((p) => p.criteriaEdited.length > 0).length;
  return [
    ['PRs merged', String(prs.length)],
    ['Median PR size, changed lines', String(median(prs.map((p) => p.files.filter((f) => isWritten(f.path)).reduce((s, f) => s + f.lines, 0))))],
    ['Failed Verify runs per PR', perPr(prs, (p) => p.failedRuns)],
    ['Commits after the PR opened, per PR', perPr(prs, (p) => p.reworkCommits)],
    ['PRs with a commit after it opened', share(prs.filter((p) => p.reworkCommits > 0).length, prs.length)],
    ['Review comments per PR', perPr(prs, (p) => p.reviewComments)],
    ['Changes requested per PR', perPr(prs, (p) => p.changesRequested)],
    [`Reworked within ${REWORK_DAYS} days of merge`, share(prs.filter((p) => reworked.has(p.number)).length, prs.length)],
    ['Task PRs, criteria edited after refined', share(withEditedCriteria, tasks.length)],
    ['Task PRs, task re-refined', share(tasks.filter(wasReRefined).length, tasks.length)],
  ];
}

export function formatTable(title, columns) {
  const [first] = columns;
  const labels = first.rows.map(([label]) => label);
  const width = Math.max(...labels.map((l) => l.length));
  const colWidth = Math.max(...columns.flatMap((c) => [c.name.length, ...c.rows.map(([, v]) => v.length)]));
  const line = (label, values) => `${label.padEnd(width)}  ${values.map((v) => v.padStart(colWidth)).join('  ')}`;
  return [
    title,
    '',
    line('', columns.map((c) => c.name)),
    ...labels.map((label, i) => line(label, columns.map((c) => c.rows[i][1]))),
  ].join('\n');
}

const PR_QUERY = `query($owner: String!, $name: String!, $endCursor: String) {
  repository(owner: $owner, name: $name) {
    pullRequests(states: MERGED, first: 50, after: $endCursor, orderBy: {field: CREATED_AT, direction: ASC}) {
      pageInfo { hasNextPage endCursor }
      nodes {
        number headRefName createdAt mergedAt mergeCommit { oid }
        commits(first: 250) { nodes { commit { oid committedDate parents { totalCount } } } }
        reviews(first: 100) { nodes { state body author { __typename login } } }
        reviewThreads(first: 100) { nodes { comments(first: 1) { nodes { author { __typename login } } } } }
      }
    }
  }
}`;

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const run = (cmd, args) => execFileSync(cmd, args, { cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
const git = (...args) => run('git', args);

const shown = new Map();
function fileAt(commit, path) {
  const key = `${commit}:${path}`;
  if (!shown.has(key)) {
    try {
      shown.set(key, execFileSync('git', ['show', key], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
    } catch {
      shown.set(key, null);
    }
  }
  return shown.get(key);
}
const statusAt = (commit, path) => {
  const text = fileAt(commit, path);
  return text === null ? null : metaValue(text, 'Status');
};

function refinedCommit(commit, file) {
  for (const sha of git('log', '--format=%H', commit, '--', file).split('\n').filter(Boolean)) {
    if (statusAt(sha, file) === 'refined' && statusAt(`${sha}^`, file) !== 'refined') return sha;
  }
  return null;
}

function readPrs(since) {
  const [owner, name] = run('gh', ['repo', 'view', '--json', 'nameWithOwner', '--jq', '.nameWithOwner']).trim().split('/');
  const nodes = run('gh', [
    'api', 'graphql', '--paginate', '-f', `query=${PR_QUERY}`, '-F', `owner=${owner}`, '-F', `name=${name}`,
    '--jq', '.data.repository.pullRequests.nodes[] | tojson',
  ])
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line))
    .filter((node) => node.mergedAt >= since);
  const runs = JSON.parse(
    run('gh', ['run', 'list', '--workflow', 'verify.yml', '--event', 'pull_request', '--limit', '10000', '--json', 'headSha,conclusion']),
  );

  return prsFromGraphql(nodes).map((pr) => {
    const m = pr.mergeCommit;
    const files = parseNumstat(git('diff', '--numstat', '--no-renames', `${m}^1`, m));
    const taskMoves = files
      .map((f) => f.path)
      .filter((path) => TASK_FILE.test(path))
      .map((file) => ({ file, from: statusAt(`${m}^1`, file), to: statusAt(m, file) }));
    const opened = Date.parse(pr.createdAt);
    const reworkCommits = pr.commits.filter(
      (c) => !c.merge && Date.parse(c.committedAt) > opened && !isStatusOnly(git('show', '--format=', '--unified=0', '--no-renames', c.oid)),
    ).length;
    const enriched = { ...pr, files, taskMoves, reworkCommits, failedRuns: failedRuns(pr, runs) };
    enriched.criteriaEdited = implementedTasks(enriched).filter((file) => {
      const refined = refinedCommit(m, file);
      return refined !== null && criteriaEdited(fileAt(refined, file), fileAt(m, file));
    });
    return enriched;
  });
}

function parseArgs(argv) {
  const value = (flag) => {
    const i = argv.indexOf(flag);
    return i === -1 ? undefined : argv[i + 1];
  };
  return { since: value('--since') ?? SINCE, betterment: value('--betterment') };
}

if (isMainScript(import.meta.url)) {
  const { since, betterment } = parseArgs(process.argv.slice(2));
  const prs = readPrs(since);
  const context = { reworked: reworkedAfterMerge(prs), reRefined: reRefinements(prs) };
  const column = (name, set) => ({ name, rows: summarize(set, context) });

  if (betterment) {
    const sha = git('rev-parse', `${betterment}^{commit}`).trim();
    const cutoff = prs.find((p) => p.mergeCommit === sha)?.mergedAt ?? git('show', '-s', '--format=%cI', sha).trim();
    const { baseline, window } = splitWindow(prs, cutoff, sha);
    console.log(formatTable(`Product task PRs around ${sha.slice(0, 8)}, merged ${cutoff}`, [
      column('Baseline', baseline),
      column(`Window ${window.length}/${WINDOW_SIZE}`, window),
    ]));
    console.log(`\nWindow PRs: ${window.map((p) => `#${p.number}`).join(' ') || 'none yet'}`);
  } else {
    console.log(formatTable(`PRs merged since ${since}`, [
      column('All PRs', prs),
      column('Task PRs', prs.filter(isProductTaskPr)),
    ]));
  }
  console.log(`
Size leaves out lockfiles and generated code. A commit after the PR opened
leaves out merges and commits that only change task statuses or tick boxes.
Review comments count threads and review bodies by people, not bots. Rework
is a later PR changing the same non-doc file within ${REWORK_DAYS} days.`);
}
