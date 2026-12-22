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

## Open questions

1. **What if the edited name already exists?** An admin corrects "reactjs" to
   "react", which is in the catalogue.
   - **Refuse with 409** (recommended): the admin rejects "reactjs" instead,
     and its employees lose that rating and add "react" themselves.
   - **Merge:** the employees move to "react" and keep their ratings. This is
     kinder, but needs a new event, a rule for someone who has both, and the
     same for subscriptions and demands. It would be a task of its own.
2. **Can an approved skill be renamed later?** Recommended: no, only while it
   waits, which is what you asked for. The alternative gives the Skills page
   an edit for every skill.
3. **Rejecting also deletes managers' subscriptions and project demands that
   use the skill,** as a delete does today. Is that right here too?
   Recommended: yes. It only matters if unapproved skills show to managers
   (task 04, question 1).
4. **Do we keep who decided and when?** Recommended: no, the service log is
   enough. The alternative stores the admin and the time with the skill.

## Acceptance criteria

- [ ] Controller and security tests show an admin listing, approving, editing
      and rejecting, a manager and a plain user getting 403, an unknown id 404
      and an invalid name 400, with `./mvnw test` in `microservices`.
- [ ] A test on PostgreSQL shows that when an approval and a rejection meet,
      one succeeds, the other gets 409 and an approved skill is never deleted,
      with `./mvnw verify` in `microservices`.
- [ ] A test on Valkey shows that after an edit the new name finds the skill
      and the old one does not, with `./mvnw verify` in `microservices`.
- [ ] A test shows that a rejection publishes `SkillDeletedEvent` and an
      approval does not, with `./mvnw verify` in `microservices`.
- [ ] `make verify` is green.
