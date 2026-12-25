# Task 04: Rating changes that overlap end in the right state

- **Status:** needs-refinement
- **Iteration:** [16](../iteration-16.md)
- **Covers:** DW-3

## Why

`OwnProfileService.updateCompetenceRating` reads the competence, asks the
catalog for the skill's name, and then saves. Two things can happen meanwhile:

- **The competence is removed**, by the user in another tab or because an admin
  rejected the skill. The update then changes no row, which Spring Data JDBC
  does not report for an entity without a version. The user is told that the
  rating was saved, and a manager can be emailed about it.
- **Another skill's rating changes.** Each event lists the person's skills as
  read before the save. If Java and Docker go from 3 to 4 at the same time,
  neither event has both at 4. A manager who subscribed to both at 4 is not
  told, and later raises do not cross those minimums again. The rating buttons
  of different skills can be used at the same time in one tab.

## Scope

- Changing the rating of a competence that is gone answers 404, stores nothing
  and publishes nothing.
- When changes to two skills overlap and together newly meet a subscription,
  its owner is emailed once.

## Constraints

- [Iteration 12 task 13](../iteration-12.md) dropped duplicate mail for one
  skill changed in two tabs. This is about different skills and a missed mail.
- No outbox and no lock across services, as in
  [the architecture](../../architecture.md#key-decisions).
- PO, 2026-12-25: exactly one email, "if there is no big performance cost". One
  person's rating changes take turns on a database lock inside
  competence-profile-service, as project-service's allocations do. The lock costs
  one short statement, and only overlapping changes of the same person wait.
- No other service is called and no event is sent while the lock is held. The
  previous rating is read under it.
- PO, 2026-12-25: saving several skills, one of which was removed meanwhile,
  stores that one again. The save already does this; it stays so.

## Open questions

**None.**

## Acceptance criteria

- [ ] A test on PostgreSQL shows that a rating change whose competence is
      removed before the save answers 404 and publishes no event, with
      `./mvnw verify` in `microservices`. It fails today.
- [ ] A test shows that of two overlapping changes to different skills, exactly
      one event lists both new ratings, through both ways of saving, with
      `./mvnw verify` in `microservices`. It fails today.
- [ ] `make verify` is green.
