# Task 12: Check notification recipient eligibility at delivery

- **Status:** needs-refinement
- **Iteration:** [11](../iteration-11.md)
- **Covers:** DW-6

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

- Subscription ownership comes from the authenticated Keycloak subject.
- Delivery must withhold employee data whenever eligibility is unconfirmed.

## Open questions

- Should a temporary identity lookup failure retry delivery or drop the
  notification? Retrying preserves eligible mail but needs a bounded policy.

## Acceptance criteria

- [ ] A delivery test covers a demotion or disablement after queuing, a
      changed address, unavailable eligibility, and self-suppression
      after an address change. An eligible subscriber still receives a
      notification when a rating crosses their minimum. Run
      `make verify COMPONENTS=competence-matching-service`.
