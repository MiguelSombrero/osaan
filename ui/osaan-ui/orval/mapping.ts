// The browser's API is the Next.js backend-for-frontend (src/app/api/), not the services'. Its
// paths differ from the services' (the profile of the signed-in user is read at
// /api/competences/{employeeId}, the service reads /v1/competences), so the generated browser
// code is built from a *view* of each service spec: this table says which operations the User UI
// consumes and which Next.js route serves each one. Everything else in the generated code
// (schemas, constraints, response shapes) still comes from the spec.
//
// To consume another operation, add a row; an operation with no row is not generated.
import type { InputTransformerFn } from 'orval';

type Json = Record<string, unknown>;

export interface Route {
  /** The Next.js API path. `{name}` segments are path parameters. */
  path: string;
  /** Names the generated function and hook, when the service's operationId would not fit. */
  operationId?: string;
  /** Path parameters the browser sends that the service does not have; the BFF ignores them. */
  extraPathParams?: string[];
  /** Query parameters the browser names differently from the service: service name to browser name. */
  renameQuery?: Record<string, string>;
  /** Query parameters the browser always sends, though the service treats them as optional. */
  requireQuery?: string[];
  /**
   * The browser's request body is stricter than the service's: a copy of the body schema without
   * the properties the BFF fills in (`omit`) and with the ones the browser must send (`require`).
   */
  body?: { name: string; omit?: string[]; require?: string[] };
  /** Statuses the BFF answers besides success. 401 and 503 (session) are always possible. */
  errors: number[];
}

/** Per spec key, then the service's operationId. */
export type Mapping = Record<string, Record<string, Route>>;

const READ_ERRORS = [500];
const WRITE_ERRORS = [400, 500];

export const MAPPING = {
  skills: {
    getSkills: { path: '/api/skills', errors: WRITE_ERRORS },
  },
  competences: {
    getProfile: {
      path: '/api/competences/{employeeId}',
      extraPathParams: ['employeeId'],
      errors: READ_ERRORS,
    },
    createCompetences: {
      path: '/api/competences/{employeeId}',
      extraPathParams: ['employeeId'],
      body: { name: 'CreateCompetence', omit: ['id', 'employeeId'], require: ['rating'] },
      errors: WRITE_ERRORS,
    },
    updateCompetenceRating: {
      path: '/api/competences/{employeeId}/{id}',
      extraPathParams: ['employeeId'],
      body: { name: 'UpdateCompetenceRatingRequest', require: ['rating'] },
      errors: WRITE_ERRORS,
    },
    deleteCompetence: {
      path: '/api/competences/{employeeId}/{id}',
      extraPathParams: ['employeeId'],
      errors: READ_ERRORS,
    },
    search: {
      path: '/api/employees/search',
      operationId: 'searchEmployees',
      renameQuery: { rating: 'minRating' },
      requireQuery: ['skillName', 'minRating'],
      errors: [404, ...WRITE_ERRORS],
    },
  },
  subscriptions: {
    getSubscriptions: { path: '/api/subscriptions', errors: [404, ...READ_ERRORS] },
    createSubscription: { path: '/api/subscriptions', errors: [404, ...WRITE_ERRORS] },
    deleteSubscription: { path: '/api/subscriptions/{id}', errors: [404, ...READ_ERRORS] },
  },
} satisfies Mapping;

export type MappingKey = keyof typeof MAPPING;

const METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'];

// What the Next.js route handlers send for a failure.
const BFF_ERROR = {
  type: 'object',
  description: 'An error from the Next.js backend-for-frontend',
  properties: { error: { type: 'string' }, message: { type: 'string' }, details: {} },
  required: ['error'],
};

const ERROR_DESCRIPTIONS: Record<number, string> = {
  400: 'The request was rejected before it reached the service',
  401: 'The session has ended',
  404: 'The resource was not found',
  500: 'The service call failed',
  503: 'The session could not be checked right now; retry',
};

const errorResponse = (status: number) => ({
  description: ERROR_DESCRIPTIONS[status],
  content: status === 404
    ? { 'application/problem+json': { schema: { $ref: '#/components/schemas/ProblemDetail' } } }
    : { 'application/json': { schema: { $ref: '#/components/schemas/BffError' } } },
});

const refName = (schema: Json | undefined) => String(schema?.$ref ?? '').replace('#/components/schemas/', '');

/**
 * Orval's `input.override.transformer` for one service spec: keeps the mapped operations, moves
 * them to their Next.js paths and says where the BFF differs from the service.
 */
export function toBrowserSpec(key: MappingKey): InputTransformerFn {
  const routes: Mapping[string] = MAPPING[key];
  return (spec) => {
    const source = spec as unknown as { paths: Record<string, Record<string, Json>>; components?: { schemas?: Record<string, Json> } };
    const schemas: Record<string, Json> = { ...source.components?.schemas, BffError: BFF_ERROR };
    if (!Object.values(routes).some((route) => route.errors.includes(404))) delete schemas.ProblemDetail;
    const paths: Record<string, Record<string, unknown>> = {};
    const mapped = new Set<string>();

    for (const item of Object.values(source.paths)) {
      for (const method of METHODS) {
        const operation = item[method];
        const route = operation && routes[operation.operationId as string];
        if (!operation || !route) continue;
        mapped.add(operation.operationId as string);
        paths[route.path] ??= {};
        paths[route.path][method] = browserOperation(operation, route, schemas);
      }
    }

    const missing = Object.keys(routes).filter((id) => !mapped.has(id));
    if (missing.length > 0) throw new Error(`orval/mapping.ts maps operations the ${key} spec does not have: ${missing.join(', ')}`);

    allowNullEmployee(schemas);
    const view = { paths, components: { schemas } };
    // No `security`: the browser sends its session cookie, the BFF adds the bearer token.
    return { ...spec, ...(anyId(view) as typeof view) } as unknown as Parameters<InputTransformerFn>[0];
  };
}

function browserOperation(operation: Json, route: Route, schemas: Record<string, Json>) {
  const parameters = ((operation.parameters as Json[] | undefined) ?? []).map((parameter) => {
    if (parameter.in !== 'query') return parameter;
    const name = route.renameQuery?.[parameter.name as string] ?? (parameter.name as string);
    const schema = { ...(parameter.schema as Json) };
    // The service declares `rating` as any number, and takes an integer from 1 to 5.
    if (name === 'minRating') Object.assign(schema, { type: 'integer', format: 'int32', minimum: 1, maximum: 5 });
    return { ...parameter, name, required: route.requireQuery?.includes(name) || parameter.required === true, schema };
  });
  for (const name of [...(route.extraPathParams ?? [])].reverse()) {
    parameters.unshift({ name, in: 'path', required: true, schema: { type: 'string' } });
  }

  const responses: Record<string, unknown> = {};
  for (const [status, response] of Object.entries(operation.responses as Json)) {
    if (status.startsWith('2')) responses[status] = response;
  }
  for (const status of new Set([...route.errors, 401, 503])) responses[String(status)] = errorResponse(status);

  const { security: _security, requestBody, ...rest } = operation;
  void _security;
  return {
    ...rest,
    ...(route.operationId ? { operationId: route.operationId } : {}),
    parameters,
    ...(requestBody ? { requestBody: browserBody(requestBody as Json, route, schemas) } : {}),
    responses,
  };
}

function browserBody(requestBody: Json, route: Route, schemas: Record<string, Json>): Json {
  if (!route.body) return requestBody;
  const json = (requestBody.content as Json)['application/json'] as Json;
  const schema = json.schema as Json;
  const itemsOrSelf = schema.type === 'array' ? (schema.items as Json) : schema;
  const base = schemas[refName(itemsOrSelf)];
  if (!base) throw new Error(`orval/mapping.ts: request body of ${route.path} is not a component schema`);

  const { omit = [], require = [], name } = route.body;
  const properties = Object.fromEntries(Object.entries(base.properties as Json).filter(([property]) => !omit.includes(property)));
  const required = [...new Set([...((base.required as string[] | undefined) ?? []), ...require])].filter((property) => !omit.includes(property));
  schemas[name] = { ...base, properties, required };

  const replacement = { $ref: `#/components/schemas/${name}` };
  return { ...requestBody, content: { ...(requestBody.content as Json), 'application/json': { ...json, schema: schema.type === 'array' ? { ...schema, items: replacement } : replacement } } };
}

// Every id in the specs is `format: uuid`, which Zod 4 checks against RFC 4122 (version and variant
// bits). Java's UUID parser, so the services, takes any 8-4-4-4-12 hex id, and the seeded skill
// catalog holds ids such as 7a8b9c0d-1e2f-3a4b-5c6d-7e8f9a0b1c2d that Zod rejects, which made the
// BFF answer 400 to a valid write. The browser view therefore describes an id by its shape.
const ANY_ID_PATTERN = '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';

function anyId<T>(node: T): T {
  if (Array.isArray(node)) return node.map(anyId) as T;
  if (node === null || typeof node !== 'object') return node;
  const copy: Json = {};
  for (const [key, value] of Object.entries(node as Json)) copy[key] = anyId(value);
  if (copy.format === 'uuid') {
    delete copy.format;
    copy.pattern = ANY_ID_PATTERN;
  }
  return copy as T;
}

// GET /v1/competences answers "employee": null for a user without an employee record, although
// the spec does not declare it nullable. A generated response schema must not be stricter than
// what the service sends.
function allowNullEmployee(schemas: Record<string, Json>) {
  const profile = schemas.CompetenceProfile;
  const employee = (profile?.properties as Json | undefined)?.employee;
  if (employee) (profile.properties as Json).employee = { oneOf: [employee, { type: 'null' }] };
}
