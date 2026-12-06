# Task 01: Security headers and static delivery in both UIs

- **Status:** needs-refinement
- **Iteration:** [7](../iteration-7.md)
- **Covers:** DW-1

## Why

Review findings AU-16, AU-17 and UI-14, checked on 2026-12-06:

- **No security headers.** Neither UI sends `X-Content-Type-Options`,
  `Referrer-Policy` or a CSP `frame-ancestors`, so another site can frame
  the admin UI for clickjacking. The admin frontend's nginx
  (`ui/osaan-admin-ui/frontend/default.conf`) adds none. osaan-ui's
  `next.config.ts` sets no `headers()`.
- **`X-Powered-By`.** Express (the admin backend) and Next.js both send it
  by default, which names the framework to anyone probing.
- **Fonts from Google.** The admin UI's `index.html` loads Roboto and
  Merriweather from `fonts.googleapis.com`. Every page view sends the user's
  address to Google, and the UI breaks offline. osaan-ui already
  self-hosts its fonts with `next/font/local`.
- **Admin static delivery.** nginx serves the bundle without gzip and
  without cache headers, so the hashed assets are re-validated on every
  load. Vite emits one 696 kB chunk (the review's build), above Vite's own
  500 kB warning.

## Scope

- Both UIs answer every page and API response with:
  - `X-Content-Type-Options: nosniff`;
  - `Referrer-Policy: strict-origin-when-cross-origin`;
  - `Content-Security-Policy: frame-ancestors 'none'`;
  - and without `X-Powered-By`.
- The admin UI serves its fonts itself, and neither UI makes a request to
  Google.
- The admin UI's nginx gzips text assets. It caches hashed files under
  `/assets/` for a year as `immutable`, and serves `index.html` with
  `no-cache`.
- The admin UI's pages are loaded per route (`React.lazy`), and no chunk
  is over 500 kB.

## Constraints

- A full CSP (`script-src`, `style-src`) is out of scope. Next.js needs
  nonces for it and MUI injects styles, so it would be a task of its own.
  `frame-ancestors` is the clickjacking defence the finding asks for.
- **Headers in each app.** Decided by the PO at refinement on 2026-12-06
  ("In each app"): nginx `add_header`, `next.config.ts` `headers()` and
  Express set them, so they apply in Compose and local runs too, and each
  UI's tests prove them. No gateway filter.
- **Fonts from `@fontsource`.** Decided by the PO at refinement on
  2026-12-06, as an approved new dependency: `@fontsource/roboto` and
  `@fontsource/merriweather` in the admin frontend, imported from the
  bundle.

## Open questions

**None.**

## Acceptance criteria

- [ ] A test of each UI's response headers fails today and passes after:
      the admin backend's suite with supertest (`npm test` in
      `ui/osaan-admin-ui/backend`), and osaan-ui's header config through
      `next.config.ts` (`npm test` in `ui/osaan-ui`)
- [ ] `npm run build` in `ui/osaan-admin-ui/frontend` prints no chunk over
      500 kB
- [ ] On k3d, `curl -sI` against both UIs' pages and an admin asset shows
      the headers, `Content-Encoding: gzip` and the cache headers, and a
      browser loads both UIs with no request to a Google host
- [ ] `make verify` passes, and `make cluster-verify` passes the smoke and
      both e2e workflows
