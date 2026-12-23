# Task 02: Read a colleague's profile

- **Status:** needs-refinement
- **Iteration:** [15](../iteration-15.md)
- **Covers:** DW-2

## Why

A profile can only be read by its owner. `GET /v1/competences` answers the
caller's own, and `GET /v1/competences/employees`, which reads other people's
competences, is for managers. The home page already shows every user a
colleague's name and one rating, with the employee id but no way to go on.

## Scope

- Any signed-in user reads one colleague's profile by employee id: first
  name, last name, email and competences.
- An id that no employee has answers 404. An employee without competences
  answers an empty list.
- No roles and no Keycloak id reach the browser.
- osaan-ui's BFF route for it, with its row in `orval/mapping.ts`, the
  generated client and the OpenAPI export.
- The manager-only reads (search, holders and the read for up to twenty
  people) stay manager-only.
- No page yet: [task 03](03-colleague-profile-page.md) builds it.

## Constraints

- **Who sees what is decided.** PO, 2026-12-16
  ([iteration 11 task 09](../iteration-11/09-profile.md#constraints)): "Name
  and email are also public, but roles is not. Roles should be visible only
  to user itself." Public means "Any signed-in user".
- competence-profile-service already joins the employee and the skill names
  for the caller's own profile, so it answers this one too.
- A read of someone else's profile changes nothing. Today's own-profile read
  removes competences whose skill is deleted; this one only leaves them out.

## Open questions

1. **Is the employee id fine in the page's address?** Recommended: yes. It is
   a random UUID, the home page's data already carries it, and it says
   nothing about the person. The alternative, a readable name, needs a rule
   for two people with the same name.
2. **Does a colleague's profile show when each skill was last rated?** The
   home page shows it for the latest seven. Recommended: no, the profile
   looks as the owner's own does, without dates.

## Acceptance criteria

- [ ] Controller and security tests show that a plain user reads a
      colleague's profile, an unknown id answers 404, a malformed id 400 and
      no token 401, and that the manager-only reads still answer a plain user
      403, with `./mvnw test` in `microservices`.
- [ ] A test shows that a competence whose skill is deleted is left out and
      not removed, with `./mvnw test` in `microservices`.
- [ ] A route handler test shows that the answer carries neither roles nor a
      Keycloak id, and that a malformed id is refused before a service is
      called, with `npm test` in `ui/osaan-ui`.
- [ ] `make verify` is green.
