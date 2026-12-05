# Task 14: Seeded users keep their Keycloak ids on a fresh cluster

- **Status:** done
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
- On a cluster whose seeded users already have other ids (any cluster
  created since task 07), the next sync of `keycloak-realm` gives them the
  seed's ids.
- `make cluster-verify` passes the smoke and both e2e workflows on a
  cluster created by `make setup-cluster`, with no step in between.

## Constraints

- Task 07's decisions stand: the realm follows git and is applied by a
  sync Job after every sync of its Application.
- **How the ids agree:** the realm-sync Job's kcadm step, which runs before
  keycloak-config-cli, creates the `osaan` realm when it is missing and
  creates the seeded users with their ids through Keycloak's partial
  import (`ifResourceExists: SKIP`). keycloak-config-cli then finds each of
  them by username and sets password, names and roles as it does today.
  The seeded ids stay as they are everywhere (`data.sql`, `LocalUserFilter`,
  the Compose realm), and no service code changes. Checked against the
  source at refinement: Keycloak 26.8.2's admin `POST /users` ignores a
  user's `id` and partial import keeps it; keycloak-config-cli 6.6.0
  creates users through `POST /users` and updates a user it finds by
  username without touching its id. Decided by the PO at refinement.
- **Repair:** on every run, a seeded user whose id differs from the seed's
  is deleted and imported again with the seed's id; a user whose id is
  already right is left alone, so a second run changes nothing. That
  user's open sessions end once. Decided by the PO at refinement.
- **Found when verifying in k3d:** keycloak-config-cli skips a realm file
  whose checksum it stored, so a user the init container had imported again
  stayed without password, names and roles; the Job turns its checksum cache
  off (`IMPORT_CACHE_ENABLED=false`) and the file applies on every run, which
  sets the seeded passwords again each time. On a cluster that ran before,
  Better Auth keeps an account under each old Keycloak id and uses it for
  users who signed in before: their calls answer 401 until the old accounts
  are deleted (the [README](../../../README.md) gives the command).
- **Dropped finding:** when an employee row with the user's email has
  another `keycloak_id`, competence-profile-service shows an empty profile
  and adding a competence fails on the unique email. Outside the seed this
  happens only when a Keycloak user is deleted and recreated, which Osaan
  does not do, and the modernization changes no behaviour. The iteration's
  closing notes drop it with that reason. Decided by the PO at refinement.

## Open questions

**None.**

## Acceptance criteria

- [x] `make verify COMPONENTS=scripts` fails today and passes after:
      every seeded employee in `employee-service`'s `data.sql` has a user
      with that `keycloak_id`, username and email in the file the
      realm-sync Job imports
- [x] `make verify COMPONENTS=scripts` runs the Job's kcadm step against
      a fake `kcadm.sh`: a missing realm is created with the seeded users,
      a second run changes nothing, and a seeded user with another id is
      recreated with the seed's id
- [x] With the `keycloak-realm` Application pointed at the branch on the
      shared cluster, `kcadm.sh get users -r osaan` shows the seed's ids,
      and `make cluster-verify` passes the smoke, User UI and admin UI
      workflows
