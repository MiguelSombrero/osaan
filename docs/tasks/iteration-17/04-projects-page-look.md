# Task 04: A new look for the Projects page

- **Status:** needs-refinement
- **Kind:** design
- **Iteration:** [17](../iteration-17.md)
- **Covers:** DW-3, DW-5

## Why

The Projects page is one white card with a row of text for each project: its
name, its people and its places. Home got a new look in
[iteration 15](../iteration-15/08-attractive-home-page.md), and next to it this
page looks unfinished. It also does not tell which projects still need someone,
which is what a manager with many projects comes to see.

## Scope

- A new look for the page, chosen by the PO from mockups, that makes it
  inviting to use.
- Each project shows its name, its people and how full it is, as today.
- **A project with a demand shows the competences it asks for and the number of
  matching teams**, such as "Osaamistarve: Java ja Python" and a round badge
  with the number. How it looks is part of the choice.
- A demand that nobody meets, a project without a demand and a number that could
  not be read each look different.
- Creating a project stays on the page.
- Empty, one project, many projects, loading and error states.
- Phone and desktop widths, and all text in Finnish and English.

## Constraints

- PO, 2027-01-02: "Haluan että Projektit sivun ilme uusitaan vastaavalla tavalla.
  Tyyliä ei tarvitse kopioida etusivulta, mutta haluan että sivun suunnittelussa
  käytetään samoja tyylillisiä menetelmiä, joilla sivusta tehdään
  houkuttelevampi käyttäjälle."
- PO, 2027-01-02, on the demand: "Projektin alla voisi olla jokin elementti joka
  kertoo tyyliin "Osaamistarve: Java ja Python" ja sen perässä pyöreä pallo jonka
  sisällä on lukumäärä montako matchia."
- The [design-task skill](../../../.claude/skills/design-task/SKILL.md) runs this
  task.
- [Task 03](03-matches-in-the-project-list.md) has merged.
- [docs/design.md](../../design.md) binds the page: WCAG 2.2 AA, no motion longer
  than five seconds and none under `prefers-reduced-motion: reduce`. It says that
  pages other than home "stay quiet". The PO's request changes that for the
  project pages, so this task updates the guide.
- The badge's number has words for a screen reader, and its meaning does not rest
  on colour alone.

## Open questions

1. Home's limits were: today's colours and fonts stay, pictures are drawn as SVG
   or approved by the PO, and motion is CSS alone. Do they hold here and in
   [task 05](05-project-page-look.md)? Proposal: yes.
2. Does the demand or its number lead somewhere of its own, such as to the teams
   on the project page? Proposal: yes, to the teams.
3. In what order are the projects? Today by name. Proposal: by name still, with
   one mockup that puts projects with an unfilled demand first.
4. Do projects with a demand show the minimum ratings too? Proposal: names only,
   as in the PO's example.

## Acceptance criteria

- [ ] The PO chose a direction, quoted here.
- [ ] Component tests show a demand with matches, with none and with more than
      50, a project without a demand and a number that could not be read, with
      `npm test` in `ui/osaan-ui`.
- [ ] An e2e test saves a demand on a project, and the Projects page shows its
      competences and the same number of teams as the project page, with
      `make e2e-preview ARGS=tests/projects.spec.ts`.
- [ ] A browser test under reduced motion finds no running animation on the page,
      with `make e2e-preview ARGS=tests/projects.spec.ts`.
- [ ] The accessibility gate scans the page empty, with projects with and without
      a demand, and after a failed load, at both widths and at 320 px, with
      `make e2e-preview ARGS=tests/osaan-ui-a11y.spec.ts`.
- [ ] `make verify` is green.
