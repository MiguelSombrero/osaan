# Task 03: Demands and their teams in the user UI

- **Status:** done
- **Kind:** design
- **Iteration:** [14](../iteration-14.md)
- **Covers:** DW-1, DW-3

## Why

A demand is close to a subscription in Find talent: conditions, a saved
list, and matches to look at. Whether the two belong on one page is
undecided, and the PO wants to compare versions before choosing. A list of
teams is also new: every result in Osaan today is one person.

## Scope

- The owner saves the demand of a project on the project page, changes it,
  removes it and can undo the removal.
- The owner sees the teams that meet the demand. Each team is one entry with
  its people, who covers which competence and how much of each is free.
- The number of people cannot be set higher than the number of competences,
  and the page makes the reason clear.
- Empty, no-team, more-than-50-teams, loading, saving and error states.
- project-service changes from a list of demands to one demand per project.
- Taking people in from a team follows in [task 04](04-add-a-matching-team.md)
  and [task 06](06-add-one-person-from-a-team.md). The mockups show where it
  goes.

## Constraints

- Iteration 11's [task 01](../iteration-11/01-design-task-skill.md)'s skill
  runs this task. The identity, shell, widths and manual checks are those of
  [docs/design.md](../../design.md).
- [Tasks 01](01-project-demands.md) and [02](02-matching-teams.md) have
  merged.
- **The three directions differ in where demands live.** PO, 2026-12-20:
  "Find Talent page may be the one for creating subscriptions for Projects
  too, or the project subscriptions will live separately from employee
  subscriptions." The PO confirmed them on 2026-12-22 ("Project, Find
  talent, both"):
  - **On the project page:** demands are a section of the project, with
    their teams beside them. Find talent does not change.
  - **In Find talent:** its conditions box gets a number of people and a
    project to save to, and the results list shows teams.
  - **Both:** a demand starts on the project page and opens Find talent with
    its conditions loaded, as a subscription's link does today.
- The project page they start from is the one built in
  [iteration 13 task 05](../iteration-13/05-project-page.md).
- The directions are clickable mockups with the seed data: add a demand,
  open its teams and take one in. Only the chosen one is built (PO,
  2026-12-22: "Yes, clickable mockups").
- Users read "osaamistarve" in Finnish and "demand" in English (PO,
  2026-12-22). "Tilaus" and "subscription" stay a manager's saved search,
  which sends mail. A demand sends none, and no text suggests it does.
- Find talent looks for teams only if the PO picks a direction that needs
  it. That task then also builds what it needs from the backend.
- **The awkward cases explain themselves** (PO, 2026-12-22: "Explain both").
  When no team meets a demand, the page says so and names the competences
  nobody outside the project has at the minimum. When each competence has someone and still no
  team is small enough, it says that more people are needed. A team larger
  than the places left shows, marked as not fitting.
- Overlap with Find talent "is OK for now" (PO, 2026-12-20). A manager's own
  subscriptions keep working whatever is chosen.
- Follow [iteration 13 task 04](../iteration-13/04-projects-page.md#constraints)
  for access checks, generated clients, error handling and both languages.

- **The PO narrowed the model at the mockups**, 2026-12-22: "I want to make
  it simpler after all. I think one project should have only one demand.
  Meaning that project might have only one demand for competence. It can be
  removed or updated." This replaces what
  [task 01](01-project-demands.md#constraints) says about ten demands,
  identical ones and editing. Its other rules hold.
- **The page**, from the chosen mockup and the PO's changes to it: the
  project's members, then "Tiimin osaamiset", then the demand with the people
  who fit beside it (below it on a phone). The description moves under the
  project's name, and the free-places text goes.

## Open questions

**None.**

## Acceptance criteria

- [x] The PO chose a direction, quoted here. PO, 2026-12-22: "A but I want to
      prototype it more: I want to make it simpler after all. I think one
      project should have only one demand. Meaning that project might have
      only one demand for competence. It can be removed or updated. Project
      page will show the matching employees or combinations of employees like
      now in A. Prototype different UI:s for this functionality. I like the
      Find Talent pages skill selection where you can select and see rating by
      coloured boxes.", then "A1 it is, but put the \"Projektin jäsenet\" the
      first element of the page, then \"Osaamistarve\" and \"Sopivat
      tekijät\". \"Kuvaus\" is removed from the body and inserted below the
      projects name in up. Remove \"10 vapaata paikkaa\" text.", and "Put
      \"Tiimin osaamiset\" after the \"Projektin jäsenet\", otherwise its
      good. No need to prototype, just build it". After
      trying the built page: "When saving there is text \"Osaamistarve
      tallennettu.\". This should be notification like the other save
      functionalities, not plain text that does not go away. Also, add little
      more padding after \"Henkilöitä enintään\" and \"Enintään yhtä monta kuin
      osaamisia: jokaisella henkilöllä on oltava tiimissä oma osaamisensa.\".
      Otherwise OK"
- [x] Tests show that saving replaces a project's demand, that two saves at
      the same moment leave one, and that a project without one answers 204,
      with `./mvnw verify` in `microservices`.
- [x] An e2e test shows `mikko` saves a demand for Java 4, Python 4 and Scrum
      4 with at most three people in a new project, sees Petri and Sari,
      Emilia and Sari, and Jari and Sari as three entries in that order, and
      removes the demand, with `make e2e-preview`.
- [x] Component tests show the number of people starts at 1, stops at the
      number of competences and follows when a competence is removed, with
      `npm test` in `ui/osaan-ui`.
- [x] Component and BFF route tests cover saving, each refusal's text,
      removing and undoing it, no team with and without a missing competence,
      more than 50 teams, a team that does not fit and a failed load, with
      `npm test` in `ui/osaan-ui`.
- [x] The e2e tests of Find talent's own search and subscriptions still
      pass, with `make e2e-preview`.
- [x] The accessibility gate scans a demand with teams, one with none and
      one being added, at both widths and at 320 px, with `make e2e-preview`.
- [x] A keyboard-only e2e run adds a demand and opens its teams, with
      `make e2e-preview`.
- [x] The criteria axe cannot see were checked on the built page at both
      widths, and the PR says how.
- [x] `make verify` is green.
