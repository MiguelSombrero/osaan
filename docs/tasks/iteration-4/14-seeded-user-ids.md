# Task 14: Seeded users keep their Keycloak ids on a fresh cluster

- **Status:** needs-refinement
- **Iteration:** [4](../iteration-4.md)
- **Covers:** DW-2, DW-4

## Why

Closing iteration 4 ran `make cluster-verify` on a freshly created cluster.
The smoke and admin e2e workflows passed, but three osaan-ui tests failed
in the `signed in as petri › competence profile` group: `/api/competences/me`
answered 200 with no competences. The same failure repeated on a second run.

The cause is a mismatch between two seeds. The seeded employees carry
`keycloak_id` values such as `a1b2c3d4-0010-4000-a000-000000000010`
(`microservices/employee-service/src/main/resources/data.sql`), and the
competence-profile service finds a user's profile through that id. Since
[task 07](07-keycloak.md) the realm is applied by keycloak-config-cli
through Keycloak's admin API, which ignores the `id` of a user and creates
random ones; the realm file's ids and Compose's imported realm still agree
with the seed. On a fresh cluster every seeded user therefore has an empty
profile. Clusters created before task 07 kept the ids from the realm
import, so no earlier check saw it.

## Scope

- On a freshly created cluster, each seeded user's Keycloak id equals the
  `keycloak_id` of the matching seeded employee, so a signed-in user sees
  their own seeded profile.
- `make cluster-verify` passes the smoke and both e2e workflows on a
  cluster created by `make setup-cluster`, with no step in between.

## Constraints

- Task 07's decisions stand: the realm follows git and is applied by a
  sync Job after every sync of its Application.

## Open questions

How should the ids agree? Options found so far, for the PO to choose:

1. Create the seeded users with their ids another way (Keycloak's partial
   import honours user ids; to be confirmed against 26.8) while
   keycloak-config-cli keeps the rest of the realm.
2. Let the sync Job write the Keycloak ids it finds into the seeded
   employees' `keycloak_id` (the service's `data.sql` rewrites them at every
   start, so this would have to move out of `data.sql`).
3. Match an employee to a user by email when no `keycloak_id` matches, and
   store the id at first sign-in. This changes the service's behaviour,
   not only the seed.

## Acceptance criteria

- [ ] A test fails today and passes after: the seeded users' ids in the
      realm file and the employees' `keycloak_id` agree, and the way the
      cluster creates the users keeps them (`make verify COMPONENTS=scripts`)
- [ ] On a fresh `make setup-cluster`, `make cluster-verify` passes the
      smoke, User UI and admin UI workflows
