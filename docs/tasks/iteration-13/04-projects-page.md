# Task 04: Projects page

- **Status:** needs-refinement
- **Kind:** design
- **Iteration:** [13](../iteration-13.md)
- **Covers:** DW-1, DW-4

## Why

A manager needs one place to see their projects and start a new one.
osaan-ui has no page for it, and its navigation holds only home, My skills
and, for managers, Find talent.

## Scope

- A Projects page that lists the signed-in manager's own projects, each
  leading to its [project page](05-project-page.md).
- Creating a project, in the way the PO chooses.
- A link to the page in the top bar, the phone's bottom navigation and the
  footer, for managers only.
- Empty, loading, saving and error states, with each outcome announced.
- The design leaves room for the list to show every project later, without
  building it.

## Constraints

- Iteration 11's [task 01](../iteration-11/01-design-task-skill.md)'s skill
  runs this task: the PO's preferences first, then three directions, then
  the PO's choice.
- The identity, shell, widths and manual checks are those of
  [docs/design.md](../../design.md).
- The page is for MANAGER and ADMIN only, and anyone else gets a 404, as on
  Find talent.
- [Tasks 01](01-projects-and-owners.md) and
  [02](02-project-service-in-the-cluster.md) have merged.

## Open questions

1. **What does the list show of each project?** Recommended: its name, how
   many of the ten places are filled, and the people's names. Demands join
   them in [iteration 14](../iteration-14.md).
2. **How is a project created?** The directions can differ here: a dialog on
   this page, a field in the list as on the admin UI's Skills, or a page of
   its own. Does creating lead straight to the new project? Recommended:
   yes, as adding people is the next thing to do.
3. **Can a project be deleted from the list, or only on its own page?**
   Recommended: only on its own page, where its people are in view.
4. **What is the list's order?** Recommended: by name. The alternative is
   newest first.
5. **Does home change?** It shows news and a manager's subscriptions today.
   Recommended: not in this iteration.
6. **What are the addresses?** Find talent is at `/manager`. Recommended:
   `/projects` and `/projects/<id>`.
7. **Are tasks 04 and 05 designed together?** Recommended: the first round
   shows both pages in each direction, so that the PO chooses a whole, and
   task 05 then refines its own page.

## Acceptance criteria

- [ ] The PO chose a direction, quoted here
- [ ] An e2e test shows `mikko` creates a project and still finds it in the
      list after a reload, and `liisa` gets a 404 and no link to the page,
      with `make cluster-verify`.
- [ ] Component and BFF route tests cover the list, creating, a refused name
      and a failed load, with `npm test` in `ui/osaan-ui`.
- [ ] The accessibility gate scans the page empty, with projects and while
      creating one, at both widths and at 320 px, in `make cluster-verify`.
- [ ] A keyboard-only e2e run creates a project, with `make cluster-verify`.
- [ ] The criteria axe cannot see were checked on the built page at both
      widths, and the PR says how.
- [ ] `make verify` is green.
