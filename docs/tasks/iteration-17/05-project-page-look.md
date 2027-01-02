# Task 05: A new look for the project page and its team's competences

- **Status:** needs-refinement
- **Kind:** design
- **Iteration:** [17](../iteration-17.md)
- **Covers:** DW-4, DW-5

## Why

The project page is a stack of white cards that grew one task at a time:
members, "Tiimin osaamiset", the demand and its teams. Nothing on it stands out,
and it has the old look.

"Tiimin osaamiset" does not answer what a manager asks. It shows four
competences, picked by how many people have them before how well, with a count
and the best level but no names. Beside them it says how many competences there
are, and there is no way to see the rest.

## Scope

- A new look for the whole page, chosen by the PO from mockups: the title band,
  the members, the team's competences, the demand and its teams.
- **The team's competences tell at a glance** which are the project's strongest
  and who has them. Every other competence of the team can be seen from the same
  section.
- What the owner does on the page today still works: adding and removing people,
  changing allocations, the demand, and taking in a team or one person of it.
- The settings button of [task 02](02-project-settings-page.md) gets its place in
  the new look.
- Empty, full, loading and error states, a project with one person and one with
  twenty.
- Phone and desktop widths, and all text in Finnish and English.

## Constraints

- PO, 2027-01-02, on the competences: "Managerin pitäisi pystyä näkemään tästä
  osiosta yhdellä vilkaisulla mitkä ovat projektin vahvimmat osaamiset ja ketkä
  osaajat ovat. Tarvittaessa hänen tulee nähdä kaikki osaamiset."
- PO, 2027-01-02, on the page: "uusitaan myös Projekti sivun ilme täysin, kuten
  etusivun ja ylempänä projektit sivun."
- The PO chose on 2027-01-02 to design the look and the competences in one task.
- The [design-task skill](../../../.claude/skills/design-task/SKILL.md) runs this
  task. The three directions differ in how the competences are shown, not only
  in layout.
- [Tasks 02](02-project-settings-page.md) and [04](04-projects-page-look.md) have
  merged. The page continues the look chosen in task 04.
- [docs/design.md](../../design.md) binds the page, as in
  [task 04](04-projects-page-look.md#constraints).
- **The strongest competence has the best single level** (PO, 2027-01-02: "Paras
  taso ensin"), then the most people at 4 or 5, then the name. One person at 5 comes
  before three at 4.
- Five of the strongest show before the rest are opened, and the mockups may vary
  the number (PO, 2027-01-02: "Kaikki käy").
- **Each direction may order the page's sections as it likes** (PO, 2027-01-02:
  "Vapaasti"). This replaces the order set in
  [iteration 14 task 03](../iteration-14/03-demands-in-the-ui.md#constraints).
- The section does not tell which of the demand's competences the team already has
  (PO, 2027-01-02: "Ei").
- The browser already has every member's competences and levels, so no service
  changes.

## Open questions

**None.**

## Acceptance criteria

- [ ] The PO chose a direction, quoted here.
- [ ] Component tests show the strongest competences in the agreed order with the
      people who have them, every competence once the rest are opened, and the
      states without people, without competences and after a failed load, with
      `npm test` in `ui/osaan-ui`.
- [ ] An e2e test opens all of the team's competences with the keyboard alone and
      finds one that did not show at first, with
      `make e2e-preview ARGS=tests/projects.spec.ts`.
- [ ] The e2e tests of staffing a project, its demand and its teams still pass,
      with `make e2e-preview ARGS=tests/projects.spec.ts`.
- [ ] A browser test under reduced motion finds no running animation on the page,
      with `make e2e-preview ARGS=tests/projects.spec.ts`.
- [ ] The accessibility gate scans the page empty, full, with a demand and with
      all competences open, at both widths and at 320 px, with
      `make e2e-preview ARGS=tests/osaan-ui-a11y.spec.ts`.
- [ ] `make verify` is green.
