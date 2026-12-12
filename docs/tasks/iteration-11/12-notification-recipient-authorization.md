# Task 12: Check notification recipient eligibility at delivery

- **Status:** dropped
- **Iteration:** [11](../iteration-11.md)
- **Covers:** none

## Why

Project review M2. A subscription stores the owner's address. Delivery
uses that address without checking whether the owner still has access
to manager notifications. A disabled or demoted manager can keep
receiving employee information, and an address change takes effect only
when the owner returns to the subscription API.

## Scope

- Check the subscriber's current eligibility and address before sending,
  including on delayed delivery and retry.
- Use the stable subject for self-notification suppression.
- Cover existing subscriptions and keep the threshold-crossing rule.

## Constraints

- **Dropped.** The gap is real, but closing it needs a Keycloak service
  account that may read users, which no client in the realm has, its
  secret in both environments, an admin API client in the service and a
  retry policy, and a change to `CompetenceRatedEvent`, which carries no
  Keycloak id. What leaks is a colleague's name, email and one rating, to
  a manager since demoted or disabled. Osaan has only seeded users and no
  deprovisioning.
  The PO approved the review's verdicts on 2026-12-12: "All the
  verdicts approved".
- Subscription ownership comes from the authenticated Keycloak subject.
- Delivery must withhold employee data whenever eligibility is unconfirmed.

## Open questions

**None.**

## Acceptance criteria

- [ ] A delivery test covers a demotion or disablement after queuing, a
      changed address, unavailable eligibility, and self-suppression
      after an address change. An eligible subscriber still receives a
      notification when a rating crosses their minimum. Run
      `make verify COMPONENTS=competence-matching-service`.
