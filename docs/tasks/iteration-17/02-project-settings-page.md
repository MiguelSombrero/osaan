# Task 02: A settings page for a project

- **Status:** needs-refinement
- **Kind:** design
- **Iteration:** [17](../iteration-17.md)
- **Covers:** DW-2, DW-5

## Why

The project page's title band holds three buttons: add a person, edit the
details and delete the project. A manager staffs a project often, edits it
rarely and deletes it once, yet the red delete button is always next to the one
they use most.

## Scope

- A settings page for each project, at an address of its own, with a look the PO
  chooses from mockups.
- It edits the name, the description and the maximum number of people, and
  deletes the project after today's confirmation.
- The project page has one button with a descriptive symbol, such as a
  cogwheel, that leads to the settings. Its edit and delete buttons go away, and
  adding a person stays.
- The settings page leads back to the project.
- Loading, saving, failure and not found states, with each outcome announced.
  After a deletion the manager lands on the Projects page, as today.
- Phone and desktop widths, and all text in Finnish and English.

## Constraints

- PO, 2027-01-02: "Haluan että nämä painikkeet siirtyvät erilliselle project
  settings sivulle. Projektin etusivulle jää vain painike, esimerkiksi
  hammasratas tai jokin muu kuvaava symboli, josta pääsee projektin asetuksiin."
- [Task 01](01-maximum-people.md) has merged, so that all three fields move at
  once.
- **The page is designed from mockups** (PO, 2027-01-02: "Mockupit"). The
  [design-task skill](../../../.claude/skills/design-task/SKILL.md) runs this
  task, within the limits of
  [task 04](04-projects-page-look.md#constraints).
- [Task 04](04-projects-page-look.md) has merged, and the page continues its look.
  [Task 05](05-project-page-look.md) decides where the button sits on the new
  project page. Until then it is in today's title band.
- The PO accepted these, 2027-01-02 ("Kaikki käy"):
  - Saving stays on the settings page and shows the notice other saves use.
  - Unsaved changes are dropped without a question when the owner leaves.
  - The symbol shows alone on a phone, and with the word "Asetukset" from tablet
    width up.
- Access is the project page's: managers only, and a project that is not the
  caller's own is not found.
- [docs/design.md](../../design.md) binds the page. The symbol has an accessible
  name, and it is a link, as it goes to another page.
- project-service does not change.

## Open questions

**None.**

## Acceptance criteria

- [ ] The PO chose a direction, quoted here.
- [ ] An e2e test opens the settings from the project page, changes all three
      fields, sees them on the project page after a reload, and deletes the
      project, with `make e2e-preview ARGS=tests/projects.spec.ts`.
- [ ] A keyboard-only e2e run does the same, and the focus is in the page after
      saving and after deleting, with
      `make e2e-preview ARGS=tests/projects.spec.ts`.
- [ ] Component tests cover a name already in use, a failed save that keeps the
      entered values, a failed deletion and a project that is not found, with
      `npm test` in `ui/osaan-ui`.
- [ ] A browser test under reduced motion finds no running animation on the page,
      with `make e2e-preview ARGS=tests/projects.spec.ts`.
- [ ] The accessibility gate scans the settings page, also with an error and
      with the deletion being confirmed, at both widths and at 320 px, with
      `make e2e-preview ARGS=tests/osaan-ui-a11y.spec.ts`.
- [ ] `make verify` is green.
