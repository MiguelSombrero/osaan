# Task 05: Mail about new matching teams

- **Status:** dropped
- **Iteration:** [14](../iteration-14.md)
- **Covers:** none

## Why

A subscription in Osaan mails its owner when someone newly matches. The PO
calls a demand a subscription, so an owner may expect the same: nobody has
Python 4 today, and Osaan tells them when somebody does.

It is harder than for one person. competence-matching-service decides from
the rating event alone, which carries the skills of the person who changed.
A team also depends on everyone else's ratings, which that service does not
have, and an event handler holds no token to ask for them.

## Scope

- The owner of a project is mailed when a rating change makes at least one
  new team possible for one of its demands.
- One mail per owner for each rating change, however many teams it makes
  possible: one new person can complete dozens.
- The mail names the project, the demand and the person whose change did it.
- A change that makes no new team possible mails nobody.

## Constraints

- **Dropped at refinement.** The PO chose, 2026-12-22, "Drop it": the
  request never asked for mail, and it needs everyone's ratings without a
  signed-in user's token. The owner sees the current teams when they open
  the project.
- The mail goes to the address the owner's token last carried, as for
  subscriptions: event handlers hold no token
  ([architecture](../../architecture.md#key-decisions)).
- The teams in the mail and on the page follow the same rule, proved by the
  same cases as [task 02](02-matching-teams.md).
- [Tasks 01](01-project-demands.md) and [02](02-matching-teams.md) have
  merged.

## Open questions

**None.**

## Acceptance criteria

- [ ] A test shows that a change which completes a team mails the owner
      once, one that completes several mails once, one that leaves the
      demand unmet mails nobody, and so does one for a team that was already
      possible, with `./mvnw test` in `microservices`.
- [ ] A test shows the mail's teams and the page's follow the same cases,
      with `./mvnw verify` in `microservices`.
- [ ] An e2e test shows a rating by one user completes a team for `mikko`'s
      demand and one mail arrives that names the project, with
      `make cluster-verify`.
- [ ] `make verify` is green.
