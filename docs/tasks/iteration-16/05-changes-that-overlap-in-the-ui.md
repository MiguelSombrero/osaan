# Task 05: osaan-ui loses no edit and hides no failure

- **Status:** needs-refinement
- **Iteration:** [16](../iteration-16.md)
- **Covers:** DW-4

## Why

Three places in osaan-ui go wrong when the user acts while a change is still
being saved, or when an answer is slow:

- **A demand's edits are lost.** In `project-demand.tsx` the skills and people
  can be edited during a save, but when it succeeds the page goes back to what
  was sent and says that it was saved.
- **A failed rating is not shown.** On My skills every row shares one mutation.
  Rating a second skill before the first has answered drops the first one's
  result, so its error or its "updated" notice never shows.
- **Adding a person waits for the team search.** `use-project-staffing.ts`
  waits for four reloads after a change, the demand's teams among them. When
  the team search is slow or failing, the dialog stays on "saving" through its
  retries although the person has been added.

## Scope

- An edit made while a demand is saving is kept, and shows as not saved.
- Each skill on My skills shows its own pending state and its own failure.
- A staffing dialog closes once the change is stored and the project has
  reloaded. The other lists reload behind it.

## Constraints

- The dialogs' existing answers to conflicts (capacity or demand changed
  meanwhile) stay as they are.
- `competence-profile-panel.tsx` is almost 290 lines. Moving a row with its
  mutations into a file of its own is part of this task.
- [Iteration 15 task 10](../iteration-15/10-show-skill-growth.md) works on the
  same panel, so this follows it.

## Open questions

- Where does the failure of one skill's rating show: in its row, or in the
  message under the list as today, naming the skill? Suggested: in its row.

## Acceptance criteria

- [ ] A test shows that a skill added to a demand during a save is still there
      after it, marked as not saved, with `npm test` in `ui/osaan-ui`. It fails
      today.
- [ ] A test shows that when the first of two quick ratings fails, its failure
      shows, with `npm test` in `ui/osaan-ui`. It fails today.
- [ ] A test shows that the dialog closes while the team search has not
      answered, with `npm test` in `ui/osaan-ui`. It fails today.
- [ ] `make verify` is green.
