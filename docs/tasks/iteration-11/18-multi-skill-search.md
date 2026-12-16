# Task 18: Search by several skills at once

- **Status:** needs-refinement
- **Iteration:** [11](../iteration-11.md)
- **Covers:** DW-4, DW-9

## Why

[Task 07](07-find-talent.md) built Find talent's layout against today's
search, which takes one skill name and returns only that skill for each
person, in no set order. A manager looks for people who have several skills
together, for example Java 4 and Docker 4, and wants the best match first.
The PO split this off task 07, 2026-12-15: "Split the task."

## Scope

- **The search takes one to five conditions**, each a catalogue skill (by
  its id) and a minimum rating. A person is a result when they meet all of
  them. An unknown skill id finds nobody, as an unknown name does today.
- **Each result carries a score**, the sum of the person's ratings in the
  conditions, and results come best score first, equal scores by surname
  and then first name.
- **Each result carries the person's ten best skills**: the skills of the
  conditions first, then their highest-rated other skills (equal ratings by
  skill name). The team panel shows them for everyone on the team.
- **The conditions box takes up to five conditions**, in the layout task 07
  built: a list of conditions and one field to add a skill. The box and the
  results follow the service's score and order.
- **"Tilaa haku" waits while the box holds several conditions.** A
  subscription holds one condition until [task 20](20-multi-condition-subscriptions.md)
  merges, so with more than one condition in the box the button is disabled
  and a short line, in the page's quiet voice, says a subscription takes one
  condition for now. Task 20 removes the wait.
- **Everything that searches follows**: the BFF route `/api/employees/search`
  with its validation, the generated client and mocks, and home's match
  counts, which run today's single-skill search for each subscription.

## Constraints

- Runs after [task 08](08-subscriptions.md), which built the conditions box
  and "Tilaa haku", and before [task 20](20-multi-condition-subscriptions.md).
  [Task 19](19-remove-subscriptions-page.md) is independent of it.
- **In iteration 11, with 19 and 20.** The PO chose, 2026-12-16, "All in 11;
  button waits": the order is 19, 18, 20, and between 18 and 20 the button
  waits as above.
- **Five conditions, shared with subscriptions.** The PO chose, 2026-12-16,
  "Five, shared; ties by name". The API rejects a sixth condition, a skill
  listed twice and a rating outside 1 to 5 with 400.
- **The ten skills put the conditions first.** The PO chose, 2026-12-16,
  "Conditions first, then best".
- **The endpoint is replaced, not extended.** The PO chose, 2026-12-16,
  "Replace it, UI moves in the same PR": the single-skill search goes, and
  the service, its committed OpenAPI export, the generated client, the BFF
  and home move together. Dev may fail one Testkube run while the images
  arrive one after another, which is fixed forward; staging promotes both
  together.
- Conditions are catalogue skill ids, never names: the box already holds
  the id, and a renamed skill then cannot change what a search means.
- The widths, the quiet voice and the strings' one word for subscription
  follow [task 08's constraints](08-subscriptions.md#constraints).

## Open questions

**None.**

## Acceptance criteria

- [ ] An automated test shows a person who meets only one of two conditions
      is not returned, a person who meets both is, the order is the sum of
      the ratings with equal scores by surname and then first name, the ten
      skills hold the conditions' skills first, and six conditions, a
      repeated skill and a rating of 6 are 400, with `./mvnw test` in
      `microservices`.
- [ ] A repository test on PostgreSQL shows the query returns exactly the
      people who meet every condition, with `./mvnw verify` in
      `microservices`.
- [ ] `src/components/manager/__tests__/` and the BFF route's tests pass,
      updated: the box holds five conditions and not six, the search sends
      the conditions, and "Tilaa haku" is disabled with its line while the
      box holds two, with `npm test` in `ui/osaan-ui`.
- [ ] The e2e test of Find talent searches by two skills and shows the
      person who has both first, with `make cluster-verify`.
- [ ] The accessibility gate passes for Find talent with several
      conditions in the box, in `make cluster-verify`.
- [ ] `make verify` is green.
