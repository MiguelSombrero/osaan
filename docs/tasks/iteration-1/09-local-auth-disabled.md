# Task 09: A local run works, signed in or not

- **Status:** done
- **Iteration:** [1](../iteration-1.md)
- **Covers:** none
- **PR:** [#35](https://github.com/MiguelSombrero/osaan/pull/35)

## Why

The `local` profile disables authentication, but some endpoints read the
user from the token. With auth off there is none, so
`GET /v1/competences` (competence-profile-service) and
`GET /v1/subscriptions` (competence-matching-service) return 500. A UI run
with `npm run dev` against local services cannot use them. Found while
running [iteration 0 task 05](../iteration-0/05-compose-infra-only.md).

A UI signed in against the Compose Keycloak fares worse. skill-catalog,
employee and competence-matching still validate a sent token while auth is
off, against the default issuer `https://keycloak.local/realms/osaan`, and
answer 500; competence-profile-service ignores the token. Seen in both UIs
for skill-catalog and competence-profile; for the other two it is read from
their security configuration.

The admin UI also has two problems of its own with sign-in on. Its backend
crashes at startup with the development default `REDIS_ENABLED=false`
(`"session.store" must be of type object`). And without a
`LOGIN_REDIRECT_URL`, which `.env.development` does not set, signing in or
out ends on `Cannot GET /` at the backend.

## Scope

- With sign-in off in the `local` profile, both UIs can use the services
  and user-specific requests use a seeded identity.
- With sign-in on, the local services validate Compose Keycloak access
  tokens and use the signed-in user's identity and roles.
- The admin backend started for local development with sign-in on does not
  crash at startup.
- Signing in to and out of the admin UI run with `npm run dev` ends in the
  admin UI.
- The local-run READMEs show how to use both modes.

## Constraints

- The two admin UI problems belong to this task. The PO, asked on
  2026-11-28: "Yes, add them".
- Task 09 is separate and follows [task 06](06-service-configuration.md).
  Continue to use the `local` profile for local infrastructure in both
  modes.
- The default local mode turns sign-in off. All four service security
  chains ignore bearer headers in this mode. The competence profile and
  subscription endpoints use the same seeded `mikko` identity for reads
  and writes. This identity is available only when running locally with
  auth off.
- The explicit local sign-in mode validates tokens against the Compose
  Keycloak issuer, `http://localhost:8080/realms/osaan`. It applies the
  existing role checks and uses the validated subject for ownership.
- When local admin sign-in is enabled and Redis is off, use the OIDC
  middleware's encrypted session cookie. Keep the Redis-backed session
  configuration for runs with Redis enabled. The local default return
  destination after sign-in and sign-out is the Vite frontend.

## Open questions

**None.**

## Acceptance criteria

- [x] `make verify COMPONENTS=employee-service,skill-catalog-service,competence-profile-service,competence-matching-service`
      exercises each service's local auth-off security chain with and
      without a bearer header. Profile and subscription tests verify that
      reads and writes use the seeded identity in both cases. Auth-enabled
      tests verify that protected requests require a valid token and the
      required role, and that user-specific requests use its subject.
- [x] `make verify COMPONENTS=admin-backend` starts the admin backend with
      sign-in on and Redis off, and verifies that both sign-in and sign-out
      return to the frontend using the development defaults.
- [x] With `make up` and the documented local settings, the competence
      profile and subscriptions load without sign-in. With local sign-in
      enabled, a seeded user can load their own profile and subscriptions
      and the admin UI returns to Vite after sign-in and sign-out.
- [x] `make cluster-verify COMPONENTS=employee-service,skill-catalog-service,competence-profile-service,competence-matching-service,osaan-admin-backend`
      passes.
