# Task 20: The services run with JVM settings sized for their containers

- **Status:** needs-refinement
- **Iteration:** [1](../iteration-1.md)
- **Covers:** DW-7
- **PR:** link, added when the PR opens

## Why

The four services run Java 25 with only the truststore options in
`JAVA_TOOL_OPTIONS`, so every memory setting is the JVM's default. Each
uses 275–345 Mi under a 512 Mi limit, about 1.2 Gi together, and the
default garbage collector and thread pools are sized for larger machines
than a 512 Mi container.

## Scope

- The services start with JVM settings chosen for a small container
  (garbage collector, heap, metaspace, code cache, thread stacks), and
  their thread pools are sized to match.
- Memory requests and limits follow the measured usage.
- Startup still fits task 11's two-minute startup probe, and the services'
  tests and the e2e tests pass.

## Constraints

- Follows [task 06](06-service-configuration.md), which decides where each
  setting lives.
- Every setting is checked against the Java 25 and Spring Boot 4.2 docs,
  not memory.

## Open questions

- Agenda item 7: are the settings for k3d only, or for every environment?

## Acceptance criteria

- [ ] `make verify COMPONENTS=scripts` tests that every service's rendered
      deployment carries the chosen JVM settings and memory request and
      limit.
- [ ] `make cluster-verify` passes for all four services, and each one's
      memory and startup time are recorded in the PR before and after.
