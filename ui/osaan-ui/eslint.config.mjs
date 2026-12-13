import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  {
    // A route handler calls a service through the generated server client (src/api/generated/server/),
    // which carries the service's own paths and parameter names; a hand-written call is not checked.
    files: ['src/app/api/**/route.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        paths: [{
          name: '@/lib/server-api',
          message: 'Call the service through its generated function in @/api/generated/server/ (npm run generate:client), so the spec checks the call.',
        }],
      }],
    },
  },
  // .stryker-tmp: a failed or interrupted mutation run leaves a copy of the code there
  globalIgnores(['.stryker-tmp/**', '.next/**', 'out/**', 'build/**', 'next-env.d.ts', 'src/api/generated/**']),
]);
