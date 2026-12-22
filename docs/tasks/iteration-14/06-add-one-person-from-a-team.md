# Task 06: Add one person from a team and narrow the demand

- **Status:** needs-refinement
- **Kind:** design
- **Iteration:** [14](../iteration-14.md)
- **Covers:** DW-6

## Why

An owner may want one person of a team now and decide on the rest later.
Members do not count towards a demand
([task 02](02-matching-teams.md#constraints)), so once that person is in,
the demand still asks new people for what they already bring, and the others
of their team no longer show.

## Scope

- From a team of two or more, the owner adds one of its people to the
  project with an allocation, under the same limits as any other member.
- The owner is then offered to narrow the demand to what is still missing,
  and can keep it as it is.
- A person who meets the whole demand alone is a team of one, which
  [task 04](04-add-a-matching-team.md) handles.

## Constraints

- [Task 04](04-add-a-matching-team.md) has merged. Iteration 11's
  [task 01](../iteration-11/01-design-task-skill.md)'s skill runs this task,
  inside the direction chosen in [task 03](03-demands-in-the-ui.md).
- The PO asked for both ways in on 2026-12-22
  ([task 04](04-add-a-matching-team.md#constraints)) and chose "Offer to
  narrow it".
- **The narrowed demand** drops every competence the added person meets at
  its minimum. Its number of people is one less, or the number of
  competences left when that is smaller. Java 4, Python 4 and Scrum 4 for at
  most three people becomes Python 4 for one person when Jari joins.
- Narrowing replaces the demand in one transaction, so the owner never has
  both or neither. When the project already has the narrowed demand, only
  the old one is removed. The service works out what is left from the
  ratings at that moment, not from the page.
- Adding the person and narrowing are two steps: a failed narrowing leaves
  the person in the project and the demand as it was, and says so.
- The allocation field starts empty with the free share beside it, as in
  [task 04](04-add-a-matching-team.md#constraints).

## Open questions

**None.**

## Acceptance criteria

- [ ] The PO chose a direction, quoted here
- [ ] A test shows the narrowed demand for the example above, for one where
      the number of people falls by one only, and for one where it falls to
      the number of competences left, with `./mvnw test` in `microservices`.
- [ ] Tests on PostgreSQL show that a failed narrowing keeps the old demand,
      and that narrowing to a demand the project already has leaves that one
      alone, with `./mvnw verify` in `microservices`.
- [ ] A test shows another manager and an admin get 404 and a plain user
      403, with `./mvnw test` in `microservices`.
- [ ] An e2e test shows `mikko` adds Emilia from a team for Java 4, Python 4
      and Scrum 4, accepts narrowing, and sees a demand for Python 4 and one
      person whose only team is Sari, with `make cluster-verify`.
- [ ] Component tests show that declining keeps the demand and that a team
      of one offers no narrowing, with `npm test` in `ui/osaan-ui`.
- [ ] The accessibility gate scans adding one person and the offer to
      narrow, at both widths and at 320 px, in `make cluster-verify`.
- [ ] The criteria axe cannot see were checked on the built page at both
      widths, and the PR says how.
- [ ] `make verify` is green.
