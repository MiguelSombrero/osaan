// After a spec or orval/mapping.ts changes, run `npm run generate:client` and commit the result.
import { defineConfig, type OutputOptions } from 'orval';
import { MAPPING, toBrowserSpec, type MappingKey } from './orval/mapping';

const SERVICES = '../../microservices';

const SPECS = {
  skills: 'skill-catalog-service/openapi/public.json',
  competences: 'competence-profile-service/openapi/competence-profile.json',
  employees: 'employee-service/openapi/public.json',
  subscriptions: 'competence-matching-service/openapi/subscriptions.json',
  projects: 'project-service/openapi/projects.json',
} satisfies Record<MappingKey, string>;

const input = (key: MappingKey) => ({
  target: `${SERVICES}/${SPECS[key]}`,
  override: { transformer: toBrowserSpec(key) },
  validation: true,
});

const serviceInput = (key: MappingKey) => ({
  target: `${SERVICES}/${SPECS[key]}`,
  validation: true,
  ...(key === 'projects' && { filters: { mode: 'include' as const, operationIds: Object.keys(MAPPING.projects) } }),
});

function client(key: MappingKey): OutputOptions {
  return {
    mode: 'split',
    target: `src/api/generated/${key}/${key}.ts`,
    client: 'react-query',
    httpClient: 'fetch',
    mock: {
      // One handler per declared status as well, so a test can answer e.g. 401 through them.
      generators: [{ type: 'msw', generateEachHttpStatus: true }],
    },
    override: {
      mutator: { path: 'src/api/fetcher.ts', name: 'customFetch' },
      // Return the body, not { data, status, headers }: customFetch rejects on non-2xx.
      fetch: { includeHttpResponseReturnType: false },
      // Ratings are the numbers a mock most often fills: keep them in the valid 1..5.
      mock: { required: true, numberMin: 1, numberMax: 5 },
    },
  };
}

// The route handlers' calls to the services, from the unchanged specs (no browser view).
function server(key: MappingKey, mutator: string): OutputOptions {
  return {
    mode: 'single',
    target: `src/api/generated/server/${key}.ts`,
    client: 'fetch',
    httpClient: 'fetch',
    override: {
      mutator: { path: 'src/lib/service-clients.ts', name: mutator },
      fetch: { includeHttpResponseReturnType: false },
    },
  };
}

function zod(key: MappingKey): OutputOptions {
  return {
    mode: 'single',
    target: `src/api/generated/zod/${key}.ts`,
    client: 'zod',
    override: { zod: { coerce: { query: true, param: true } } },
  };
}

export default defineConfig({
  skills: { input: input('skills'), output: client('skills') },
  competences: { input: input('competences'), output: client('competences') },
  employees: { input: input('employees'), output: client('employees') },
  subscriptions: { input: input('subscriptions'), output: client('subscriptions') },
  projects: { input: input('projects'), output: client('projects') },
  projectsServer: { input: serviceInput('projects'), output: server('projects', 'projectFetch') },
  projectsZod: { input: input('projects'), output: zod('projects') },
  skillsServer: { input: serviceInput('skills'), output: server('skills', 'skillCatalogFetch') },
  competencesServer: { input: serviceInput('competences'), output: server('competences', 'competenceProfileFetch') },
  employeesZod: { input: input('employees'), output: zod('employees') },
  employeesServer: { input: serviceInput('employees'), output: server('employees', 'employeeFetch') },
  subscriptionsServer: { input: serviceInput('subscriptions'), output: server('subscriptions', 'competenceMatchingFetch') },
  skillsZod: { input: input('skills'), output: zod('skills') },
  competencesZod: { input: input('competences'), output: zod('competences') },
  subscriptionsZod: { input: input('subscriptions'), output: zod('subscriptions') },
});
