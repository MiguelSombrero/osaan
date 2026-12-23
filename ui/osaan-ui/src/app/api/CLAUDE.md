# API route handlers (BFF) — agent conventions

The browser calls these routes; they call the microservices.

## Handlers

- Wrap every handler body in `handleRoute` (`src/lib/route-handler.ts`), which answers
  `application/problem+json`:

  | Failure | Answer |
  |---|---|
  | Input rejected by `validate(schema, value)` | 400 with the field errors |
  | No session, or a token the service rejected | 401, the sign-in response |
  | Service 4xx (`UpstreamError`) | Passed through |
  | Service 5xx | 502 |
  | No answer in `SERVICE_REQUEST_TIMEOUT_MS`, 5 s (`UpstreamUnavailableError`), or the session cannot be checked | 503, retryable |
  | Anything else | 500 |

- Service text of a 5xx and stack traces stay in the server log
- Never build a service path in a handler: call the generated server client
  (`src/api/generated/server/`), which goes through `fetchWithAuth` for the token, the timeout and
  the errors. Its mutators are in `src/lib/service-clients.ts`
- `src/proxy.ts` checks an API request only for a cookie: the handler reads the session itself,
  through `getAccessToken` or `fetchWithAuth`
- A manager handler checks MANAGER or ADMIN against the current access token
  (`requireManagerAccess`) and forwards that same token as `{ accessToken }`
- Never put a dynamic segment in an upstream call before `parsePathParams(<generated Params
  schema>, params)`: Next decodes `%2F`, so an unchecked id climbs out of its route
- `/api/competences/me` and `/api/employees/me` take the user from the session, so no id is in the path

## Generated code (`orval/mapping.ts`)

- The mapping lists each service operation the browser consumes and its Next.js route. To consume
  another, add a row and the route handler, then `npm run generate:client`
- It also holds where the browser contract differs from the service spec: the BFF's problem+json
  failures, required or omitted body fields, the BFF's own answer of `/api/employees/me` (`null`
  before a first save made a record)
- The server client is generated from the unchanged service specs, so after a renamed parameter
  `type-check` fails on the handler that still sends the old name

## Tests

Follow `skills/__tests__/route.test.ts`.

- Import the handler (`import { GET } from '../route'`) and call it: no HTTP server, no MSW
- Stub upstream with `vi.mock('@/lib/server-api', () => ({ fetchWithAuth: vi.fn() }))` and
  `mockReset()` it in `beforeEach`; a failing service is
  `mockRejectedValue(new UpstreamError(404, problem))` (`@/lib/upstream-errors`)
- Build the request by hand: `new NextRequest(url, { method, body })`
- Dynamic segments are the second argument, as a promise: `{ params: Promise.resolve({ id }) }`
- Per endpoint: valid input forwards upstream with the expected path and method
  (`expect.objectContaining`), and **one** invalid input returns 400 and leaves `fetchWithAuth`
  uncalled. Each validation rule is tested once, at its schema
