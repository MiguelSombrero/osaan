# Iteration 3 — User UI

Goal: osaan-ui runs on current Next.js, Tailwind and authentication, and
its main user flows are covered end to end.

## Done when

Written at refinement.

## Tasks

Planned, one line each. Task files are written when this iteration is
refined.

1. **e2e coverage first:** Playwright tests for sign-in, browsing skills,
   editing a competence profile and creating a subscription, so the
   upgrades below are verified against them.
2. **Next.js 15 → 16**, `eslint-config-next` to match. Next 16 renames
   `middleware.ts` to `proxy.ts` and postdates model training: read the
   docs shipped in `node_modules/next/dist/docs/`, never memory.
3. **Authentication:** NextAuth 4 → its maintained successor, or another
   current option — decided at refinement.
4. **Tailwind CSS 3 → 4.**
5. **One Redis client:** `redis` 4 and `@upstash/redis` are both
   dependencies; keep one, at its current version.
6. **osaan-ui generates its API code with Orval** (decided at iteration 0
   refinement): types, Zod schemas and MSW mocks from the exported service
   specs replace the hand-written `src/types/` and request schemas (old TODO
   "add some library for generating API related models").
7. **osaan-ui's image runs as non-root,** with the `securityContext` the
   shared `osaan-ui` chart takes since iteration 2 task 7 (decided at
   iteration 2 refinement). The three UI image folders also get a
   `.dockerignore` (found in iteration 2 task 7): each Dockerfile runs
   `npm ci` and then `COPY . .`, so an image built from a checkout, as
   `make cluster-verify` builds it, takes the host's `node_modules`.
8. **Valid OpenAPI specs from the services,** before task 6 (found in
   iteration 2 task 5): skill-catalog-service's specs fail Orval's
   validation (an OAuth2 security scheme with `scheme` and
   `bearerFormat`), declare every response as `*/*`, and give error
   responses the success schema instead of ProblemDetail. The admin UI's
   `orval.config.ts` turns validation off and its `customFetch` parses by
   `Content-Type` until this is fixed.
