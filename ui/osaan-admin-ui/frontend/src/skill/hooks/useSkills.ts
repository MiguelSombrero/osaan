import { keepPreviousData, useQueryClient } from '@tanstack/react-query';
import {
  useCreateSkill as useGeneratedCreateSkill,
  useDeleteSkill as useGeneratedDeleteSkill,
} from '@/api/generated/admin-skills/admin-skills';
import { getGetSkillsQueryKey, useGetSkills } from '@/api/generated/skills/skills';
import type { GetSkillsParams } from '@/api/generated/skills/skills.schemas';

export function useSkills(params: GetSkillsParams, searchPending: boolean) {
  // The page resets before the new debounced term arrives. Keep the current rows through both.
  return useGetSkills(params, {
    query: { enabled: !searchPending, placeholderData: keepPreviousData },
  });
}

function useInvalidateSkills() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: getGetSkillsQueryKey() });
}

export function useCreateSkill() {
  return useGeneratedCreateSkill({ mutation: { onSuccess: useInvalidateSkills() } });
}

export function useDeleteSkill() {
  return useGeneratedDeleteSkill({ mutation: { onSuccess: useInvalidateSkills() } });
}
