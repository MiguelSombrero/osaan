# Task 05: Approve, edit or reject an added skill

- **Status:** needs-refinement
- **Iteration:** [15](../iteration-15.md)
- **Covers:** DW-4, DW-5

## Why

[Task 04](04-user-added-skills.md) lets users add skills that nobody has
reviewed. An admin can delete a skill today but can neither approve nor rename
one: the catalogue has no operation that changes a skill.

## Scope

- An admin lists the skills waiting for a decision, in pages.
- An admin approves one, with its name as it is or edited. The edited name and
  the approval are saved together, and employees who have the skill keep it
  and their ratings under the new name.
- An admin rejects one. It disappears from the catalogue and from every
  employee's competences.
- Any admin decides on any skill. When two decide on the same one, the first
  decision holds and the second is told so: a late rejection never deletes an
  approved skill.
- The API with its OpenAPI export committed. No page yet:
  [task 06](06-admin-review-page.md) builds it.

## Constraints

- [Task 04](04-user-added-skills.md) has merged.
- **Rejecting uses the clean-up a delete already has.** `SkillDeletedEvent`
  removes the skill's competences and the subscriptions that use it, and a
  project's demand with it goes when next read.
- Services store the skill's id and read its name from the catalogue, so a new
  name shows everywhere without an event. The cache is the exception: it also
  finds a skill by name, and the old name must stop finding it.
- No notification to the employee (PO, 2026-12-22: "not for now").
- PO, 2026-12-23: an edited name that another skill has is refused with 409,
  and nothing changes. The admin can reject the skill instead. Merging two
  skills is not in this iteration.
- PO, 2026-12-23: a skill is renamed only while it waits.
- PO, 2026-12-23: rejecting also removes the managers' subscriptions and
  project demands that use the skill, as a delete does today.
- PO, 2026-12-23: who decided and when is written to the service log, not
  stored.
- **A rejection can be repeated**, as a delete can today: rejecting a skill
  that is already gone publishes the event again and succeeds, which repairs a
  rejection whose event was not sent. Approving one that is gone is 404.

## Open questions

**None.**

## Acceptance criteria

- [ ] Controller and security tests show an admin listing, approving, editing
      and rejecting, a manager and a plain user getting 403, approving an
      unknown id 404, and an invalid name 400, with `./mvnw test` in
      `microservices`.
- [ ] A test on PostgreSQL shows that when an approval and a rejection meet,
      the first one holds: a late rejection gets 409 and deletes nothing, a
      late approval gets 404. An edit to a taken name gets 409. Run with
      `./mvnw verify` in `microservices`.
- [ ] A test on Valkey shows that after an edit the new name finds the skill
      and the old one does not, with `./mvnw verify` in `microservices`.
- [ ] A test shows that a rejection publishes `SkillDeletedEvent`, a repeated
      one publishes it again and an approval does not, with `./mvnw verify` in
      `microservices`.
- [ ] `make verify` is green.
