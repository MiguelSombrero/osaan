# Task 08: Subscriptions in Find talent

- **Status:** needs-refinement
- **Kind:** design
- **Iteration:** [11](../iteration-11.md)
- **Covers:** DW-4

## Why

A manager subscribes to skill criteria and gets an email when a matching
profile appears. Today that lives on its own page (`/subscriptions`), with a
composer for a new subscription and a list of cards. Its function is almost
the same as [Find talent](07-find-talent.md)'s: both find employees by a
skill and a minimum level. A subscription is a search that is saved. The PO
dropped the separate page, 2026-12-15: "I want to drop Subscriptions page
and add subscription functionality in the Find Talent page." The page itself
goes in [task 19](19-remove-subscriptions-page.md). This task builds the
subscriptions where they now belong.

## Scope

- **"Tilaa haku" in Find talent's conditions box**, beside "Hae", saves the
  conditions in the box as a subscription. It works whether or not the
  search finds anyone. A search that is already a subscription shows
  "Tilattu" instead, and cannot be subscribed twice.
- **"Tilauksesi" under the conditions**, in the same side panel (a section
  that opens and closes on a phone): each subscription with its conditions
  and how many people match it now, those with matches first, and a button
  to remove it.
- **Picking a subscription loads its conditions into the box and searches**,
  so the people who match it are the results list, where they can be added
  to the team. The results header says the search is a subscription.
- **`/manager?subscription=<id>` opens Find talent with that subscription
  loaded**, so that other pages can link to it. An id that is not one of the
  signed-in manager's subscriptions opens the page as if it had no
  parameter.
- **Feedback** after subscribing and removing, an empty list, loading, and a
  failed load or write, each announced without moving focus.
- What a subscription shows comes from data the BFF already serves (skill,
  minimum level, opened date, the search for the matches). Anything more
  becomes a new task.

## Constraints

- [Task 01](01-design-task-skill.md)'s skill runs this task, in
  [task 04](04-app-shell.md)'s shell. The page stays for MANAGER and ADMIN
  only, and a plain user still gets a 404 at `/manager`.
- The widths, the criteria axe cannot see, the look at the built page on
  `make preview` and the recorded choice follow
  [task 01's constraints](01-design-task-skill.md#constraints).
- **The direction is E1: a saved search in the side panel.** The PO chose it
  among three built for this task, 2026-12-15: "E1, rewrite tasks". A
  subscription is a saved search, not a second kind of list: its matches
  are the results list, and there is no separate matches view.
- **The page and the work changed direction in the middle of the task.** The
  PO's brief for the first round was, 2026-12-15: "Aim for minimalism and
  simplicity. Employee wants to get things done, no need to "sell" this
  product." and "Use consistent terminology and drop "watch". Use
  subscription instead." The PO then asked for subscriptions in Find talent:
  "It doesn't matter if the search finds matches or not, user can add
  subscription anyway. Maybe there is matches already but manager don't want
  to add them to he's team, he wants to add subscription and get notified
  when the matches are found." This replaces the PO's 2026-12-13 wish that
  home's rows link to a "Tilaukset" page.
- **The voice is quiet.** Short titles, labels and statuses rather than long
  prose, and none of the decoration the old page had. The rule goes in
  [docs/design.md](../../design.md#identity) as this task's standing
  intent, worded as a preference and without rules about particular
  elements.
- **One word: "tilaus" in Finnish, "subscription" in English.** Every string
  this task adds uses it, never "vahti" or "watch". The old page's strings
  go with the page in task 19.
- **A subscription is not edited.** After a subscription is loaded,
  changed conditions are an unsaved search; "Tilaa haku" makes a new
  subscription and the old one is removed with its button. PO, 2026-12-15:
  "New search, no update". The service has no update endpoint, and this task
  adds none.
- **The mail goes for new matches only.** Subscribing mails nobody about the
  people who match already. The status after subscribing says so in one
  sentence: "Tilaus lisätty: Java 4+. Ilmoitus tulee uusista osumista." PO,
  2026-12-15: "Mail note in the status".
- **One condition until the several-condition tasks merge.** Task 07's
  conditions box holds one condition until [task 18](18-multi-skill-search.md),
  and a subscription holds one skill and one minimum until
  [task 20](20-multi-condition-subscriptions.md). Until then the box and a
  subscription each have one condition, so this task needs no backend change:
  a subscription made here is the one the service has today, and its matches
  are the search Find talent already makes. Task 20 lifts the limit.
- **Match counts are one search each**, as on home. That is fine for a
  handful of subscriptions; a batch endpoint is a task of its own if the
  number grows.
- **Home's rows and the navigation still lead to `/subscriptions`** until
  task 19 repoints them to the deep link above. That task follows this one
  at once.

## Open questions

**None.**

## Acceptance criteria

- [x] The PO chose a direction, quoted here. PO, 2026-12-15: "E1, rewrite
      tasks"
- [ ] The e2e test `a manager subscribes to a search from Find talent, and it
      survives a reload`, which subscribes to a search that finds nobody,
      reloads, loads the subscription from its row and removes it, the e2e
      test `a plain user sees a 404 for /manager`, and the keyboard flow
      "subscribe to a search from Find talent and remove it" pass in
      `make cluster-verify`.
- [ ] `src/components/manager/__tests__/` passes, updated to the new
      layout, with `npm test` in `ui/osaan-ui`. It covers subscribing with no
      matches, "Tilattu" for a search that is one already, picking a
      subscription loading its conditions, and `?subscription=` with an id
      the manager does not own.
- [ ] The accessibility gate passes for Find talent in every state it scans,
      with and without subscriptions, loading and failing.
- [ ] The criteria axe cannot see were checked on the built page at both
      widths, and the PR says how.
- [ ] `make verify` is green.
