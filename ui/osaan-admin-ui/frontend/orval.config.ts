// Generates src/api/generated/ from skill-catalog-service's committed OpenAPI specs:
// types, fetch functions, TanStack Query hooks and MSW handlers with Faker data.
// Run `npm run generate:client` after a spec changes and commit the result.
import { defineConfig, type OutputOptions } from 'orval';

const SPECS = '../../../microservices/skill-catalog-service/openapi';

function output(name: string): OutputOptions {
  return {
    mode: 'split',
    target: `src/api/generated/${name}/${name}.ts`,
    client: 'react-query',
    httpClient: 'fetch',
    clean: true,
    formatter: 'prettier',
    mock: {
      // One handler per declared status as well, so a test can answer e.g. 401 through them.
      generators: [{ type: 'msw', generateEachHttpStatus: true }],
    },
    override: {
      mutator: { path: 'src/api/fetcher.ts', name: 'customFetch' },
      // Return the body, not { data, status, headers }: customFetch rejects on non-2xx.
      fetch: { includeHttpResponseReturnType: false },
      // Every mocked field is present, so a mocked skill always has an id to delete,
      // and the paging numbers `npm run dev:mock` shows stay small.
      mock: { required: true, numberMin: 0, numberMax: 100 },
    },
  };
}

// The specs declare an OAuth2 security scheme with `scheme` and `bearerFormat`, which
// OpenAPI allows only for type http, so Orval's validation rejects them.
const input = (spec: string) => ({ target: `${SPECS}/${spec}`, unsafeDisableValidation: true });

export default defineConfig({
  skills: { input: input('public.json'), output: output('skills') },
  adminSkills: { input: input('admin.json'), output: output('admin-skills') },
});
