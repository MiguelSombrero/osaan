# Task 13: Skill cache and delete races

- **Status:** needs-refinement
- **Iteration:** [7](../iteration-7.md)
- **Covers:** DW-5

## Why

Review finding MS-17 (its race part; the identity part is iteration 6 task
15), checked on 2026-12-06:

- **A stale cache entry outlives a delete.** skill-catalog's
  `CachingSkillRepository.deleteById` evicts the name key, deletes the row,
  then evicts the id key. A `findByNameIgnoreCase` or `findById` that runs
  between the eviction and the delete reads the row that is still there
  and puts it back in the cache. skill-catalog then serves the deleted
  skill for up to an hour, the cache's TTL (`RedisCacheConfig`).
- **A competence can be saved for a skill being deleted.**
  competence-profile-service's `CompetenceService` checks that the skill
  exists (`integration.findSkillById`), then saves. If the skill is
  deleted and its `SkillDeletedEvent` consumed between the check and the
  save, the competence is saved after its skill's competences were
  removed. It points at a skill that no longer exists, and the profile
  page fails to name it.

## Scope

- After a skill is deleted, no read in skill-catalog returns it, whatever
  ran at the same time.
- A competence for a deleted skill does not survive: it is either refused
  or removed once the delete is known.
- Reading a profile that still holds a competence for an unknown skill
  shows the rest of the profile, not an error.

## Constraints

- Follows iteration 6's [task
  15](../iteration-6/15-subscriptions-by-skill-id.md) and [task
  16](../iteration-6/16-bounded-calls.md), which change the same
  `CompetenceService` and `CompetenceIntegration`.
- No distributed lock or cross-service transaction. Evicting after the
  delete commits, and a repeatable cleanup when an orphan is found, are
  enough at this scale.

## Open questions

**None.**

## Acceptance criteria

- [ ] An IT with Valkey and PostgreSQL in Testcontainers fails today and
      passes after: a read that runs between the delete's steps (forced
      with a latch) leaves no cached copy of the deleted skill.
      `./mvnw -pl skill-catalog-service -am verify`
- [ ] An IT with RabbitMQ: a competence saved after its skill's
      `SkillDeletedEvent` was consumed does not remain, and the profile
      still reads. `./mvnw -pl competence-profile-service -am verify`
- [ ] `make verify` passes, and `make cluster-verify` passes the smoke and
      both e2e workflows
