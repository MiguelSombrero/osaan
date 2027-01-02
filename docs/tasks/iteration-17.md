# Iteration 17 — Better projects

Goal: a manager sees on the Projects page which projects need competences and
whether someone meets the need, sizes each project themselves, and works on
project pages that are as inviting as home.

Iterations [13](iteration-13.md) and [14](iteration-14.md) built projects,
their demands and the matching teams. [Iteration 15](iteration-15.md) gave home
a new look, and the project pages still have the old one.

## Decided before refinement

The PO set the scope on 2027-01-02:

- **The Projects page shows each project's demand and its matches**, such as
  "Osaamistarve: Java ja Python" followed by a round badge with the number of
  matches. A match is a team, as on the project page, so both pages show the
  same number.
- **A project has its own maximum of people, from 3 to 20**, in place of the
  fixed 10. It is given when the project is created and changed where the name
  and description are.
- **The Projects page and the project page get a new look**, made with the same
  methods as home's but not copied from it. Both are design tasks. The demand
  is designed together with the Projects page. At refinement the PO made the
  settings page a design task too.
- **Editing and deleting a project move to a settings page.** The project page
  keeps only a button to it, such as a cogwheel.
- **"Tiimin osaamiset" is designed again** as part of the project page's new
  look. One glance tells the strongest competences and who has them, and all of
  them can be seen when needed.

## Done when

- **DW-1:** A manager creates a project for 3 to 20 people and later changes the
  number. Nobody can be added beyond it, and every page shows the project's own
  number.
- **DW-2:** The owner edits and deletes a project on its settings page, which
  opens from one button on the project page. The project page itself offers
  neither.
- **DW-3:** The Projects page shows, for each project with a demand, the
  competences it asks for and how many teams meet it. The number is the one the
  project page shows.
- **DW-4:** On the project page a manager sees at a glance the team's strongest
  competences and who has them, and can see every competence of the team.
- **DW-5:** The Projects page, the project page and its settings page are each
  built to a direction the PO chose, work at both widths and with reduced
  motion, and pass the accessibility gate.

## Tasks

| ID | Task | Status |
|---|---|---|
| [01](iteration-17/01-maximum-people.md) | A project has its own maximum of people | needs-refinement |
| [02](iteration-17/02-project-settings-page.md) | A settings page for a project | needs-refinement |
| [03](iteration-17/03-matches-in-the-project-list.md) | The project list tells demands and their matches | needs-refinement |
| [04](iteration-17/04-projects-page-look.md) | A new look for the Projects page | needs-refinement |
| [05](iteration-17/05-project-page-look.md) | A new look for the project page and its team's competences | needs-refinement |

**Order.** 01, 03, 04, 02, 05. 01 changes what the others show, and 03 gives 04
its demands. 04 sets the look that the other two pages continue, so 02 follows it
now that the settings page is designed too. 05 comes last: it places 02's settings
button.
