# Task 05: Project page

- **Status:** needs-refinement
- **Kind:** design
- **Iteration:** [13](../iteration-13.md)
- **Covers:** DW-1, DW-2, DW-4

## Why

The owner staffs a project on its page: who is in it, how much of each
person it takes, and who to add. Adding needs a way to find a person, and
today Osaan finds people only by skill, in Find talent. employee-service
answers employees by id or Keycloak id and has no list or search by name.

## Scope

- A page for one project with its details and its people, each with their
  allocation.
- The owner adds an employee with an allocation and removes one.
- The owner deletes the project after a confirmation that says what goes
  with it.
- The limits show before they are hit: places left of ten, and how much of a
  person is free. A refused change explains itself where the owner is
  looking and keeps what they entered.
- What finding a person needs from the backend, if the chosen direction
  needs something that does not exist.
- Empty, full (ten people), loading, saving and error states.

## Constraints

- Iteration 11's [task 01](../iteration-11/01-design-task-skill.md)'s skill
  runs this task. The identity, shell, widths and manual checks are those of
  [docs/design.md](../../design.md).
- **The directions must really differ in how an employee is added.** PO,
  2026-12-20: "I'm not decided yet which features will live on, so I want to
  see different versions", and overlap with Find talent "is OK for now".
- A project that is not the signed-in manager's own shows the not-found
  page, the same as one that does not exist.
- [Tasks 03](03-employees-and-allocations.md) and
  [04](04-projects-page.md) have merged.

## Open questions

1. **How does the owner find a person to add?** Recommended: let the three
   directions answer it, one each:
   - by name on the project page, which needs a name search in
     employee-service;
   - by skill on the project page, with Find talent's conditions and results
     built in;
   - from Find talent, whose team tray gets "Lisää projektiin" and asks for
     the project and the allocations.

   Should any of these be left out, or another one added?
2. **What becomes of "Tiimini" in Find talent?** It holds a team that is
   lost on reload, which a project now does better. Recommended: leave it
   unless the chosen direction replaces it, and decide its future once both
   can be tried.
3. **Who may search by name?** Recommended: managers only, and the search
   returns the name and email that Find talent shows today.
4. **Do a person's skills show on the project page?** Recommended: not in
   the people list. Iteration 14 brings skills to the page with demands.
5. **Does the page already leave a place for demands?** Recommended: the
   mockups show where they will go, so that iteration 14 does not redraw the
   page, and the built page has nothing there yet.
6. **What if a person's free share changes while the page is open**, because
   another manager was faster? Recommended: the save is refused, the page
   shows the new free share and keeps the entered value.

## Acceptance criteria

- [ ] The PO chose a direction, quoted here
- [ ] An e2e test shows `mikko` adds a person at 60%, is refused 50% for the
      same person in another project with the free share named, removes them
      and deletes both projects, with `make cluster-verify`.
- [ ] An e2e test shows that another user's project and an unknown id give
      the same not-found page, with `make cluster-verify`.
- [ ] Component and BFF route tests cover adding, a refused allocation, a
      full project, removing and deleting, with `npm test` in `ui/osaan-ui`.
- [ ] The accessibility gate scans the page empty, full, while adding and
      with a refused allocation, at both widths and at 320 px, in
      `make cluster-verify`.
- [ ] A keyboard-only e2e run adds and removes a person, and the focus goes
      to a logical next control after each, with `make cluster-verify`.
- [ ] The criteria axe cannot see were checked on the built page at both
      widths, and the PR says how.
- [ ] `make verify` is green.
