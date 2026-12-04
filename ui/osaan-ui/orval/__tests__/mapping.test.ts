// @vitest-environment node
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { MAPPING, toBrowserSpec, type MappingKey } from '../mapping';

const SERVICES = path.resolve(__dirname, '../../../../microservices');
const API_ROUTES = path.resolve(__dirname, '../../src/app/api');

const SPECS: Record<MappingKey, string> = {
  skills: 'skill-catalog-service/openapi/public.json',
  competences: 'competence-profile-service/openapi/competence-profile.json',
  subscriptions: 'competence-matching-service/openapi/subscriptions.json',
};

type Spec = {
  paths: Record<string, Record<string, { operationId: string; parameters?: Array<{ name: string; in: string; required?: boolean; schema: Record<string, unknown> }>; requestBody?: unknown; responses: Record<string, unknown> }>>;
  components: { schemas: Record<string, Record<string, unknown>> };
};

const specOf = (key: MappingKey) => JSON.parse(readFileSync(path.join(SERVICES, SPECS[key]), 'utf8'));
const browserSpecOf = async (key: MappingKey) => (await toBrowserSpec(key)(specOf(key))) as unknown as Spec;

function routeFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? routeFiles(full) : name === 'route.ts' ? [full] : [];
  });
}

// '/api/competences/[employeeId]/[competenceId]' and '/api/competences/{employeeId}/{id}' name the same route.
const shape = (route: string) => route.replace(/\[[^\]]+\]|\{[^}]+\}/g, '*');

describe('the mapping from the service specs to the Next.js API routes', () => {
  const routes = new Map(
    routeFiles(API_ROUTES).map((file) => [shape('/api/' + path.relative(API_ROUTES, path.dirname(file)).split(path.sep).join('/')), file]),
  );

  it('maps operations that exist in the committed specs', async () => {
    for (const key of Object.keys(MAPPING) as MappingKey[]) {
      const ids = Object.values(specOf(key).paths as Spec['paths']).flatMap((item) => Object.values(item).map((op) => op.operationId));
      for (const id of Object.keys(MAPPING[key])) expect(ids, `${key}.${id}`).toContain(id);
    }
  });

  it.each(Object.keys(MAPPING) as MappingKey[])('serves every mapped %s operation from an existing route handler', async (key) => {
    const spec = await browserSpecOf(key);
    for (const [apiPath, item] of Object.entries(spec.paths)) {
      const file = routes.get(shape(apiPath));
      expect(file, `${apiPath} has no src/app/api route`).toBeDefined();
      const source = readFileSync(file!, 'utf8');
      for (const method of Object.keys(item)) {
        expect(source, `${method.toUpperCase()} ${apiPath}`).toMatch(new RegExp(`export (async )?function ${method.toUpperCase()}\\b`));
      }
    }
  });

  it('fails when a mapped operation is missing from the spec, instead of silently dropping it', async () => {
    const spec = specOf('subscriptions');
    delete spec.paths['/v1/subscriptions/{id}'];
    await expect(Promise.resolve().then(() => toBrowserSpec('subscriptions')(spec))).rejects.toThrow(/deleteSubscription/);
  });

  it('only reads specs that are on disk', () => {
    for (const spec of Object.values(SPECS)) expect(existsSync(path.join(SERVICES, spec)), spec).toBe(true);
  });
});
