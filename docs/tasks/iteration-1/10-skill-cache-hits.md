# Task 10: The skill cache hits in Redis

- **Status:** needs-refinement
- **Iteration:** [1](../iteration-1.md)
- **Covers:** none

## Why

skill-catalog-service caches skills in Redis (Valkey), but no read is ever
served from the cache. `RedisCacheConfig` builds
`GenericJacksonJsonRedisSerializer` without type information, so a cached
`Skill` comes back as a `LinkedHashMap`. `CachingSkillRepository` then logs
`Evicting incompatible cache entry`, evicts it and reads the database.

Found while running [task 02](02-spring-upgrade.md). It predates the
upgrade: on Spring Boot 4.1.0 one `osaan-ui-e2e` run made 30 `getSkill`
calls and logged 29 evictions. The cache integration test runs with the
`test` profile, which uses Caffeine, so no test exercises the Redis
serializer.

## Scope

- A skill read twice is served from Redis the second time, by ID and by
  name.
- A test runs the cache against a real Redis or Valkey with the production
  serializer.

## Constraints

- Use a Redis value serializer typed to `Skill` that reads the existing
  JSON format. Keep the existing cache keys and expiry.
- This task can proceed independently of
  [task 06](06-service-configuration.md). The integration test exercises
  the production cache configuration with the Valkey image used by
  Compose, which follows the k3d pin.

## Open questions

**None.**

## Acceptance criteria

- [ ] `make verify COMPONENTS=skill-catalog-service` runs a Valkey
      integration test with the production cache configuration. A second
      lookup by ID and a second lookup by name each return the skill with
      one repository read per lookup pair. The test also reads an entry
      written in the pre-fix JSON format.
- [ ] `make cluster-verify COMPONENTS=skill-catalog-service` passes.
      Repeated skill lookups against the branch's pod during verification
      produce no `Evicting incompatible cache entry` warnings.
