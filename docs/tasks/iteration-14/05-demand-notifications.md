# Task 05: Mail about new matching teams

- **Status:** needs-refinement
- **Iteration:** [14](../iteration-14.md)
- **Covers:** DW-5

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

- The mail goes to the address the owner's token last carried, as for
  subscriptions: event handlers hold no token
  ([architecture](../../architecture.md#key-decisions)).
- The teams in the mail and on the page follow the same rule, proved by the
  same cases as [task 02](02-matching-teams.md).
- [Tasks 01](01-project-demands.md) and [02](02-matching-teams.md) have
  merged.

## Open questions

1. **Is mail wanted at all in this iteration?** The request describes
   looking at teams and never mentions mail. Recommended: decide it here and
   not by default. Dropping this task also drops DW-5 and leaves the rest of
   the iteration whole.
2. **When is it news?** Recommended: when the change makes a team possible
   that was not before. The alternative mails only when the demand had no
   team at all, which is quieter and misses a better match.
3. **Who computes it?** It needs everyone's ratings without a user's token.
   - **competence-profile-service**, where the ratings are (recommended): it
     would need to know the demands, through events from whoever owns them.
   - **competence-matching-service**, with its own copy of the ratings kept
     from the events. A lost event leaves the copy wrong, and events are
     published best effort.
   - **A service account** that lets the matcher ask. The PO turned that
     cost down for subscriptions on 2026-12-16.
4. **Do free time and project members count as they do on the page?**
   Recommended: the mail follows only the ratings, as allocations change
   often and would send mails of their own.
5. **Does freeing a person's allocation also make news?** Recommended: no,
   only a rating does.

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
