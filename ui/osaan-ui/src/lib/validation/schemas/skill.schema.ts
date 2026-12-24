import { z } from 'zod';
import { AddSkillBody, GetSkillsQueryParams } from '@/api/generated/zod/skills';

export const SKILL_NAME_MAX_LENGTH = 255;

export const skillNameSchema = z.string().trim().min(1).max(SKILL_NAME_MAX_LENGTH);

/**
 * What GET /api/skills accepts. The generated schema is the service's contract; the route also
 * trims and bounds the text, caps the page size and forwards only what the browser sent (the
 * service applies its own defaults), so the generated defaults are dropped.
 */
export const getSkillsRequestSchema = GetSkillsQueryParams.extend({
  query: skillNameSchema.optional(),
  page: GetSkillsQueryParams.shape.page.removeDefault().optional(),
  size: GetSkillsQueryParams.shape.size.removeDefault().max(100).optional(),
  sort: z.array(z.string().trim().min(1).max(100)).optional(),
});

/** What POST /api/skills accepts: the name alone, trimmed before the service's bounds apply */
export const addSkillRequestSchema = AddSkillBody.extend({
  name: z.string().trim().pipe(AddSkillBody.shape.name.min(1)),
});

export const skillByNameRequestSchema = z.object({ name: skillNameSchema });
