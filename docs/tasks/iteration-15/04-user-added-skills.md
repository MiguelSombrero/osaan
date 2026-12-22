# Task 04: User-added skills in the catalogue

- **Status:** needs-refinement
- **Iteration:** [15](../iteration-15.md)
- **Covers:** DW-3

## Why

Only an admin can add a skill (`POST /v1/admin/skills`). An employee whose
skill is missing cannot put it on their profile. The catalogue also knows
nothing about a skill but its name, so it could not tell an added one from a
reviewed one.

## Scope

- A skill keeps its source, admin or user, and whether it is approved.
- Any signed-in user adds a skill. It starts unapproved, whatever the request
  says. One an admin adds is approved from the start, as are all existing
  skills.
- A user-added skill keeps who added it, so that a later notification can
  reach them.
- A name the catalogue already has is refused with 409, whatever its case, and
  also when two people add it at the same moment.
- Reads of the catalogue say whether a skill is approved, and show unapproved
  ones as far as question 1 decides.
- The API with its OpenAPI export committed. The review follows in
  [task 05](05-decide-on-added-skills.md), the pages in
  [06](06-admin-review-page.md) and [07](07-add-a-missing-skill.md).

## Constraints

- skill-catalog-service owns the source, the approval and the decision.
- The schema change is a new Flyway migration. The release before it must
  still run on the new schema, so new columns have defaults that make its
  inserts valid.
- Valkey keeps a skill for up to an hour, so an entry written before this
  change has neither new field. It must not be read as unapproved.
- No notification to the user in this iteration (PO, 2026-12-22: "not for
  now").

## Open questions

1. **Where does an unapproved skill show?** You said a rejected skill is
   removed "from all employees", which suggests that several can have it.
   - **Everywhere, marked as waiting** (recommended): others find and rate it,
     so nobody adds it twice, and Find talent, subscriptions and demands work
     at once. The cost is that unreviewed text reaches colleagues, on the home
     page too.
   - **Only to the one who added it:** nothing unreviewed is public. But a
     second person who adds the same skill meets a 409 for something they
     cannot see, and every read of the catalogue needs to know who asks.
   - **To everyone's catalogue, but not to managers' search, subscriptions and
     demands** until approved: safer matches, and one more rule in three
     services.
2. **Is a rejection remembered?** If the skill is simply deleted, anyone can
   add it again the next day.
   - **Not remembered** (recommended to start with): rejecting is then today's
     delete, which already removes the skill everywhere.
   - **Remembered:** the name is kept as rejected and refused with an
     explanation. It then needs a way for an admin to change their mind.
3. **What do we keep about who added it?** Recommended: the Keycloak user id
   alone, which is enough for a later notification. The name can be looked up
   if the review page is to show it
   ([task 06](06-admin-review-page.md#open-questions), question 2).
4. **Is there a limit per person?** Recommended: at most 20 unapproved skills
   at a time, so that one person or a script cannot flood the review. The
   alternative is no limit until it is a problem.
5. **Which names are allowed?** Today: 1 to 50 characters in the API, trimmed
   and lowercased. Recommended: the same for users. The review catches the
   rest.
6. **When an admin adds a skill that is already waiting,** what happens?
   Recommended: 409 as today, with a problem code of its own so that the admin
   UI can point to the review. The alternative is to approve it silently.

## Acceptance criteria

- [ ] Controller and security tests show that a plain user adds a skill, that
      it is unapproved with source user even when the request claims
      otherwise, that an admin's is approved with source admin, and that no
      token answers 401, with `./mvnw test` in `microservices`.
- [ ] Tests on PostgreSQL show that existing skills are approved after the
      migration, and that of two requests at the same moment for one name one
      succeeds and the other gets 409, with `./mvnw verify` in
      `microservices`.
- [ ] A test on Valkey shows that an entry cached without the new fields is
      not read as unapproved, with `./mvnw verify` in `microservices`.
- [ ] A test shows that the catalogue reads show an unapproved skill to those
      the refinement decides, and to no one else, with `./mvnw verify` in
      `microservices`.
- [ ] `docs/architecture.md` says that users add skills and admins approve
      them.
- [ ] `make verify` is green.
