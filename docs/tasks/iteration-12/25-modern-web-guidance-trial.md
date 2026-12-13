# Task 25: A trial of Chrome's Modern Web Guidance

- **Status:** needs-refinement
- **Iteration:** [12](../iteration-12.md)
- **Covers:** DW-11

## Why

Agents write all of Osaan's UI code, and their sense of which browser
features are safe to use comes from their training data. Recent web features
were released after that data was collected, which is why the project
already has a rule that versions come from the registry and never from
memory. Nothing like that rule exists for the web platform. Neither UI
declares which browsers it supports (no `browserslist` and no Baseline
target), and nothing fails when code uses a feature that some of those
browsers lack.

osaan-ui is hand-built on the browser's own features with Next.js 16 and
Tailwind 4: three files use native `<dialog>` or `popover`, five have their
own dialog code, and it sets its own CSP. The admin UI uses MUI 9 for its
components but still has its own layout and CSS.

[Modern Web Guidance](https://developer.chrome.com/docs/modern-web-guidance)
1.0 (November 2026, Apache-2.0, npm `modern-web-guidance` 1.0.4) is a set
of agent skills from the Chrome team, written with the Edge, Firefox and MDN
teams. Its guides cover dialogs, popovers, forms and autofill, layout,
accessibility, performance and security, each checked against a Baseline
target. Its `legacy-scan` command lists outdated patterns in existing code.
It is used by agents and takes no PO time. Whether it finds anything that
Osaan's current tests and reviews miss is unknown, which is what this trial
is for.

## Scope

- **The Baseline target is declared** where agents read it: in
  `ui/osaan-ui/CLAUDE.md` and `ui/osaan-admin-ui/CLAUDE.md`, in the form the
  guidance reads ("This project's Baseline target is …").
- **A lint rule enforces it.** In both UIs, `npm run lint` fails on a
  JavaScript or CSS feature that is beyond the target.
- **Agents can use the guidance.** It is installed for Claude Code and Codex
  sessions, and no session sends usage data to Google.
- **One modernization pass.** `legacy-scan` and the guidance are run over
  both UIs' `src`. The agent discards false positives with the scan's own
  keep and drop rules. Each finding that remains goes to the PO, who makes
  it a task in this iteration or the next, or drops it with a one-line
  reason. The PR lists every finding and what happened to it.
- **Keep rule.** The guidance stays installed only if the PO took at least
  one finding from the pass as a task. If not, it is removed in the same
  PR, and the Baseline target and the lint rule stay.

## Constraints

- Runs after iteration 11's design tasks 02 to 10. Those tasks rewrite
  osaan-ui's pages, so a scan before them would review code that is about
  to be replaced.
- Telemetry is off for every session. The tool sends install counts, the
  agent's name, guide IDs and search queries by default, and search queries
  can describe the project. CLAUDE.md says nothing from the host machine
  leaves it.
- The fixes for findings are not part of this task. Each one is a task of
  its own.
- **Iteration 12, over both UIs**, after iteration 11's redesign. PO,
  2026-12-13: "Iter 12, both UIs".
- **The target is Baseline Widely available**, the guidance's own
  default, written as "This project's Baseline target is Baseline Widely
  available." PO, 2026-12-13: "Widely available".
- **`eslint-plugin-baseline-js` and `@eslint/css` are approved** as dev
  dependencies of both UIs, at the registry's current versions when the
  task starts (0.7.7 and 2.0.1 on 2026-12-13). PO, 2026-12-13: "Approve
  both".
- **Installed as user plugins, with `.mwgrc` committed.** The PO installs
  the Claude Code plugin (`modern-web-guidance@googlechrome`) and the Codex
  plugin on their own machine. The repository holds only `.mwgrc` at its
  root with `{"telemetry": false}`, and one line in each UI's `CLAUDE.md`
  with the install commands. No third-party skill code is committed. PO,
  2026-12-13: "User plugins + .mwgrc".

## Open questions

**None.**

## Acceptance criteria

- [ ] `npm run lint` in `ui/osaan-ui` and in `ui/osaan-admin-ui/frontend`
      fails on a planted JavaScript feature and a planted CSS feature that
      are beyond the target, and passes once they are removed.
- [ ] The PR lists every finding of the pass that was kept, with the PO's
      decision on each: a task file in iteration 12 or 13, or a one-line
      reason for dropping it.
- [ ] A session with the guidance installed retrieves a guide with
      `modern-web-guidance search "dialog"`, and with telemetry off it sends
      no request to anything other than the npm registry, which is checked
      by running it with network logging.
- [ ] `make verify` is green.
