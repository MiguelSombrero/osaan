'use client';

import { useGetSkills } from '@/api/generated/skills/skills';
import type { GetSkillsParams } from '@/api/generated/skills/skills.schemas';

export function useSkills(params: GetSkillsParams) {
  return useGetSkills(params);
}
