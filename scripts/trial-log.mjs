#!/usr/bin/env node
// The trial log of iteration 10 (docs/tasks/iteration-10.md, "Local evidence for tasks 12–15"):
// one line each time a mechanism under trial fires, in a file under the user's `.osaan`
// directory, outside every checkout, so that every worktree and both agent harnesses write to it.
//
// A line is a JSON object of seven fields, in this order, and nothing else:
//   at      the time, ISO 8601 UTC
//   task    the iteration 10 task, such as "10-12"
//   id      the probe or failure, `<command>.<name>`, such as "verify.docker"
//   branch  the branch it ran on
//   ms      the milliseconds the mechanism spent; for `<command>.<failure>.recovery`, from the failed
//           step to its first passing rerun
//   chars   the characters it showed
//   result  what it concluded: a short token such as ok, stopped, warned or unchecked
// Never command output, paths or credentials: a value that is not a short token is refused.
// Writing never throws, so a failure to log cannot change a command's result.
//
//   node scripts/trial-log.mjs [--from YYYY-MM-DD] [--to YYYY-MM-DD] [--task 10-12]
// prints the lines of a date range (UTC days, both ends included).
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { isMainScript } from './lib/main-script.mjs';

// The environment variable lets a test keep its lines apart from the real ones.
export const trialLogFile = () => process.env.OSAAN_TRIAL_LOG ?? join(homedir(), '.osaan', 'trial-log', 'trials.log');

const FIELDS = ['at', 'task', 'id', 'branch', 'ms', 'chars', 'result'];
const TOKEN = { task: /^\d+-\d+$/, id: /^[a-z0-9][a-z0-9.-]{0,59}$/, result: /^[a-z-]{1,20}$/ };
const COUNT = /^\d{1,9}$/;

function line({ task, id, branch, ms, chars, result }, at) {
  if (!TOKEN.task.test(task) || !TOKEN.id.test(id) || !TOKEN.result.test(result)) return null;
  if (!COUNT.test(String(ms)) || !COUNT.test(String(chars))) return null;
  // A branch name may hold anything git allows; keep what cannot break a line or name a path.
  const safeBranch = String(branch ?? 'unknown').replace(/[^\w./-]/g, '_').slice(0, 100);
  return JSON.stringify({ at: at.toISOString(), task, id, branch: safeBranch, ms: Number(ms), chars: Number(chars), result });
}

// True when the line was written.
export function appendTrial(entry, { at = new Date() } = {}) {
  try {
    const text = line(entry, at);
    if (!text) return false;
    const file = trialLogFile();
    mkdirSync(dirname(file), { recursive: true });
    appendFileSync(file, `${text}\n`);
    return true;
  } catch {
    return false;
  }
}

// The valid lines whose UTC day lies in the range, oldest first as written.
export function readTrials({ from, to, task } = {}) {
  let text;
  try {
    text = readFileSync(trialLogFile(), 'utf8');
  } catch {
    return [];
  }
  return text.split('\n').filter((raw) => {
    try {
      const parsed = JSON.parse(raw);
      if (Object.keys(parsed).join() !== FIELDS.join()) return false;
      const day = String(parsed.at).slice(0, 10);
      return (!from || day >= from) && (!to || day <= to) && (!task || parsed.task === task);
    } catch {
      return false;
    }
  });
}

function parseArgs(argv) {
  const options = {};
  for (let i = 0; i < argv.length; i += 2) {
    const name = argv[i]?.replace(/^--/, '');
    const value = argv[i + 1];
    if (!['from', 'to', 'task'].includes(name) || !value) throw new Error(`usage: trial-log.mjs [--from YYYY-MM-DD] [--to YYYY-MM-DD] [--task 10-12]`);
    if (name !== 'task' && !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error(`--${name} needs a date as YYYY-MM-DD, not "${value}"`);
    options[name] = value;
  }
  return options;
}

if (isMainScript(import.meta.url)) {
  try {
    const lines = readTrials(parseArgs(process.argv.slice(2)));
    if (lines.length > 0) console.log(lines.join('\n'));
  } catch (err) {
    console.error(`trial-log: ${err.message}`);
    process.exit(2);
  }
}
