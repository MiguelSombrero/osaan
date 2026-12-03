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

  const generated = Object.values(MAPPING).flatMap((operations) => Object.values(operations).map((route) => route.path));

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

  it('has no employee-create operation: POST /api/employees is not generated', () => {
    expect(generated).not.toContain('/api/employees');
    expect(Object.values(MAPPING).flatMap(Object.keys)).not.toContain('createEmployee');
  });

  it('keeps GET /api/employees/search, from the competence service search', async () => {
    const spec = await browserSpecOf('competences');
    expect(spec.paths['/api/employees/search'].get.operationId).toBe('searchEmployees');
  });

  it('fails when a mapped operation is missing from the spec, instead of silently dropping it', async () => {
    const spec = specOf('subscriptions');
    delete spec.paths['/v1/subscriptions/{id}'];
    await expect(Promise.resolve().then(() => toBrowserSpec('subscriptions')(spec))).rejects.toThrow(/deleteSubscription/);
  });

  it('describes the browser contract: query names, required inputs and BFF errors', async () => {
    const spec = await browserSpecOf('competences');
    const search = spec.paths['/api/employees/search'].get;
    expect(search.parameters).toEqual([
      expect.objectContaining({ name: 'skillName', in: 'query', required: true }),
      expect.objectContaining({ name: 'minRating', in: 'query', required: true, schema: expect.objectContaining({ type: 'integer', minimum: 1, maximum: 5 }) }),
    ]);
    expect(Object.keys(spec.paths['/api/competences/{employeeId}'].post.responses).sort()).toEqual(['201', '400', '401', '500', '503']);
    expect(spec.components.schemas.ProblemDetail).toBeUndefined();
    expect(spec.components.schemas.BffError).toBeDefined();
  });

  it('requires the rating the browser always sends, without touching the service response schema', async () => {
    const { schemas } = (await browserSpecOf('competences')).components;
    expect(schemas.CreateCompetence).toMatchObject({ required: expect.arrayContaining(['skillId', 'rating']) });
    expect(Object.keys(schemas.CreateCompetence.properties as object)).toEqual(['rating', 'skillId']);
    expect(schemas.Competence.required).toEqual(['skillId']);
    expect(schemas.UpdateCompetenceRatingRequest.required).toEqual(['rating']);
  });

  it('lets the profile response carry employee: null, as the service sends it', async () => {
    const { schemas } = (await browserSpecOf('competences')).components;
    expect((schemas.CompetenceProfile.properties as Record<string, unknown>).employee).toEqual({
      oneOf: [expect.objectContaining({ $ref: '#/components/schemas/Employee' }), { type: 'null' }],
    });
  });

  it('only reads specs that are on disk', () => {
    for (const spec of Object.values(SPECS)) expect(existsSync(path.join(SERVICES, spec)), spec).toBe(true);
  });
});

describe('ids in the browser view', () => {
  it.each(Object.keys(MAPPING) as MappingKey[])('%s: no id is format uuid, which Zod 4 checks against RFC 4122', async (key) => {
    expect(JSON.stringify(await browserSpecOf(key))).not.toContain('"format":"uuid"');
  });
});
