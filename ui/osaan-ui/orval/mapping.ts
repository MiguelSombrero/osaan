// The browser calls the BFF (src/app/api/), whose paths differ from the services', so its client is
// generated from a view of each spec: one row per operation it consumes, on its Next.js route.
import type { InputTransformerFn } from 'orval';

type Json = Record<string, unknown>;

interface Route {
  /** The Next.js API path. `{name}` segments are path parameters. */
  path: string;
  /** Names the generated function and hook, when the service's operationId would not fit. */
  operationId?: string;
  /**
   * The browser's request body is stricter than the service's: a copy of the body schema without
   * the properties the BFF fills in (`omit`) and with the ones the browser must send (`require`).
   */
  body?: { name: string; omit?: string[]; require?: string[] };
  /**
   * Statuses the BFF answers besides success: its own 400 (validation) and the 4xx a service passes
   * through; a manager route also hides itself from other users with 404. 401, 500, 502 and 503 are
   * always possible and added to every operation.
   */
  errors: number[];
  /** The BFF answers something other than the service's 200: a schema of its own, by name */
  response?: { name: string; schema: Json };
}

/** Per spec key, then the service's operationId: one route, or several that call the same operation. */
export type Mapping = Record<string, Record<string, Route | Route[]>>;

// What GET /api/employees/me answers: the service's record, or null before the first save made
// one, and the user's roles from the access token, which no service returns.
const OWN_EMPLOYEE: Json = {
  type: 'object',
  description: "The signed-in user's employee record, and the roles Osaan knows in their access token",
  properties: {
    employee: { oneOf: [{ $ref: '#/components/schemas/EmployeeDto' }, { type: 'null' }] },
    roles: { type: 'array', items: { type: 'string', enum: ['ADMIN', 'MANAGER', 'USER'] } },
  },
  required: ['employee', 'roles'],
};

// The service answers 204 for no demand, which no client can tell from a body that did not come
const PROJECT_DEMAND: Json = {
  type: 'object',
  description: "The project's demand, or null when it has none",
  properties: { demand: { oneOf: [{ $ref: '#/components/schemas/DemandResponse' }, { type: 'null' }] } },
  required: ['demand'],
};

export const MAPPING = {
  skills: {
    getSkills: { path: '/api/skills', errors: [400] },
    addSkill: { path: '/api/skills', errors: [400, 409] },
    getSkillByName: { path: '/api/skills/by-name', errors: [400, 404] },
  },
  competences: {
    getProfile: {
      path: '/api/competences/me',
      errors: [],
    },
    createCompetences: {
      path: '/api/competences/me',
      body: { name: 'CreateCompetence', omit: ['id', 'employeeId'], require: ['rating'] },
      errors: [400, 404, 409],
    },
    updateCompetenceRating: {
      path: '/api/competences/me/{id}',
      body: { name: 'UpdateCompetenceRatingRequest', require: ['rating'] },
      errors: [400, 404],
    },
    deleteCompetence: {
      path: '/api/competences/me/{id}',
      errors: [400, 404],
    },
    getRecentRatings: { path: '/api/competences/recent', errors: [] },
    getEmployeeCompetences: { path: '/api/competences/employees', errors: [400, 404] },
    getColleagueProfile: { path: '/api/competences/employees/{employeeId}', errors: [400, 404] },
    getRatingHistory: [
      // The user's own: the BFF takes the id from the session
      { path: '/api/competences/me/history', operationId: 'getOwnRatingHistory', errors: [] },
      { path: '/api/competences/employees/{employeeId}/history', errors: [400, 404] },
    ],
    search: {
      path: '/api/employees/search',
      operationId: 'searchEmployees',
      errors: [400, 404],
    },
  },
  employees: {
    searchByName: { path: '/api/employees/by-name', operationId: 'findEmployeesByName', errors: [400, 404] },
    getEmployee: {
      path: '/api/employees/me',
      operationId: 'getOwnEmployee',
      response: { name: 'OwnEmployee', schema: OWN_EMPLOYEE },
      errors: [409],
    },
  },
  subscriptions: {
    getSubscriptions: { path: '/api/subscriptions', errors: [404] },
    createSubscription: { path: '/api/subscriptions', errors: [400, 404] },
    deleteSubscription: { path: '/api/subscriptions/{id}', errors: [400, 404] },
  },
  projects: {
    listProjects: { path: '/api/projects', errors: [404] },
    createProject: { path: '/api/projects', errors: [400, 404, 409] },
    getProject: { path: '/api/projects/{id}', errors: [400, 404] },
    editProject: { path: '/api/projects/{id}', errors: [400, 404, 409] },
    availability: { path: '/api/projects/availability', errors: [400, 404] },
    addMember: { path: '/api/projects/{projectId}/members', errors: [400, 404, 409] },
    changeAllocation: { path: '/api/projects/{projectId}/members/{employeeId}', errors: [400, 404, 409] },
    removeMember: { path: '/api/projects/{projectId}/members/{employeeId}', errors: [400, 404] },
    addTeam: { path: '/api/projects/{projectId}/members/team', errors: [400, 404, 409] },
    deleteProject: { path: '/api/projects/{id}', errors: [400, 404] },
    saveDemand: { path: '/api/projects/{projectId}/demand', errors: [400, 404] },
    getDemand: {
      path: '/api/projects/{projectId}/demand',
      response: { name: 'ProjectDemand', schema: PROJECT_DEMAND },
      errors: [400, 404],
    },
    removeDemand: { path: '/api/projects/{projectId}/demand', errors: [400, 404] },
    narrowDemand: { path: '/api/projects/{projectId}/demand/narrowing', errors: [400, 404, 409] },
    teams: { path: '/api/projects/{projectId}/demand/teams', operationId: 'getDemandTeams', errors: [400, 404] },
  },
} satisfies Mapping;

export type MappingKey = keyof typeof MAPPING;

const METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'];

// What the Next.js route handlers send for a failure: a ProblemDetail (RFC 9457), as the services do.
const BFF_PROBLEM = {
  type: 'object',
  description: 'An error from the Next.js backend-for-frontend, as application/problem+json',
  properties: {
    type: { type: 'string' },
    title: { type: 'string' },
    status: { type: 'integer', format: 'int32' },
    detail: { type: 'string' },
    errors: {},
  },
  required: ['title', 'status'],
};

// Statuses every route can answer: no usable session, the BFF's own failure, a service that
// answered 5xx, and one that could not be reached or whose session could not be checked.
const ALWAYS = [401, 500, 502, 503];

const ERROR_DESCRIPTIONS: Record<number, string> = {
  400: 'The request was rejected, by the BFF before it reached the service or by the service',
  401: 'The session has ended',
  404: 'The resource was not found',
  409: 'The change conflicts with what the service holds',
  500: 'The BFF failed unexpectedly',
  502: 'The service answered with a server error',
  503: 'The service or the session could not be reached right now; retry',
};

const errorResponse = (status: number, name = 'BffProblem') => ({
  description: ERROR_DESCRIPTIONS[status],
  content: { 'application/problem+json': { schema: { $ref: `#/components/schemas/${name}` } } },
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
    const schemas: Record<string, Json> = { ...source.components?.schemas, BffProblem: BFF_PROBLEM };
    const paths: Record<string, Record<string, unknown>> = {};
    const mapped = new Set<string>();

    for (const item of Object.values(source.paths)) {
      for (const method of METHODS) {
        const operation = item[method];
        const entry = operation && routes[operation.operationId as string];
        if (!operation || !entry) continue;
        mapped.add(operation.operationId as string);
        for (const route of [entry].flat()) {
          paths[route.path] ??= {};
          paths[route.path][method] = browserOperation(operation, route, schemas);
        }
      }
    }

    const missing = Object.keys(routes).filter((id) => !mapped.has(id));
    if (missing.length > 0) throw new Error(`orval/mapping.ts maps operations the ${key} spec does not have: ${missing.join(', ')}`);

    const view = { paths, components: { schemas } };
    // No `security`: the browser sends its session cookie, the BFF adds the bearer token.
    return { ...spec, ...(anyId(view) as typeof view) } as unknown as Parameters<InputTransformerFn>[0];
  };
}

function browserOperation(operation: Json, route: Route, schemas: Record<string, Json>) {
  // A path parameter the browser's path does not have is the BFF's to fill in from the session
  const inBrowserPath = (parameter: Json) => parameter.in !== 'path' || route.path.includes(`{${parameter.name}}`);
  const parameters = ((operation.parameters as Json[] | undefined) ?? []).filter(inBrowserPath);

  const responses: Record<string, unknown> = {};
  for (const [status, response] of Object.entries(operation.responses as Json)) {
    if (!status.startsWith('2')) continue;
    // A response of the BFF's own is what it answers for the service's 204 too
    if (route.response && status === '204') continue;
    responses[status] = route.response ? ownResponse(response as Json, route.response, schemas) : response;
  }
  for (const status of new Set([...route.errors, ...ALWAYS])) {
    responses[String(status)] = errorResponse(status, ownProblem(operation, status, schemas));
  }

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

// A service problem with fields of its own (a refused team names people): the BFF passes them on
function ownProblem(operation: Json, status: number, schemas: Record<string, Json>): string | undefined {
  const content = ((operation.responses as Json)[String(status)] as Json | undefined)?.content as Json | undefined;
  const name = refName((content?.['application/problem+json'] as Json | undefined)?.schema as Json | undefined);
  if (!name || name === 'ProblemDetail') return;
  const base = (schemas.ProblemDetail.properties ?? {}) as Json;
  const extras = Object.entries(schemas[name].properties as Json).filter(([property]) => !(property in base));
  schemas[`Bff${name}`] = { ...BFF_PROBLEM, properties: { ...BFF_PROBLEM.properties, ...Object.fromEntries(extras) } };
  return `Bff${name}`;
}

function ownResponse(response: Json, own: NonNullable<Route['response']>, schemas: Record<string, Json>): Json {
  schemas[own.name] = own.schema;
  const content = response.content as Json;
  return { ...response, content: { 'application/json': { ...(content['application/json'] as Json), schema: { $ref: `#/components/schemas/${own.name}` } } } };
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

// Zod 4's uuid checks RFC 4122 bits, but the services take any 8-4-4-4-12 hex id and the seeded
// catalog holds ids Zod rejects, so the browser view checks only the shape.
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
