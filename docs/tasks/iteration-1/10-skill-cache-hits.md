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

**None.**

## Open questions

- Should the cache keep a Redis serializer typed to `Skill`, or enable
  type information in the generic one? The generic one deserializes
  whatever class the cache entry names, unless it is limited.
- Should this wait for [task 06](06-service-configuration.md), which
  changes the services' profiles and configuration files?

## Acceptance criteria

- [ ] A test stores a skill through the production cache configuration in
      Redis or Valkey and reads a `Skill` back, in `make verify
      COMPONENTS=skill-catalog-service`
- [ ] After `make cluster-verify COMPONENTS=skill-catalog-service`, the
      service has logged no `Evicting incompatible cache entry`
