// Generates src/api/generated/ for the browser: the User UI's calls to its Next.js API routes.
// Per service spec it writes types, fetch functions, TanStack Query hooks and MSW handlers with
// Faker data (<name>/), and Zod schemas of the requests and responses (zod/<name>.ts).
// orval/mapping.ts says which operations are consumed and on which Next.js route.
// Run `npm run generate:client` after a spec or the mapping changes and commit the result.
import { defineConfig, type OutputOptions } from 'orval';
import { toBrowserSpec, type MappingKey } from './orval/mapping';

const SERVICES = '../../microservices';

const SPECS = {
  skills: 'skill-catalog-service/openapi/public.json',
  competences: 'competence-profile-service/openapi/competence-profile.json',
  subscriptions: 'competence-matching-service/openapi/subscriptions.json',
} satisfies Record<MappingKey, string>;

const input = (key: MappingKey) => ({
  target: `${SERVICES}/${SPECS[key]}`,
  override: { transformer: toBrowserSpec(key) },
  // Generation fails on an invalid document; task 08 made every export valid.
  validation: true,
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
  subscriptions: { input: input('subscriptions'), output: client('subscriptions') },
  skillsZod: { input: input('skills'), output: zod('skills') },
  competencesZod: { input: input('competences'), output: zod('competences') },
  subscriptionsZod: { input: input('subscriptions'), output: zod('subscriptions') },
});
