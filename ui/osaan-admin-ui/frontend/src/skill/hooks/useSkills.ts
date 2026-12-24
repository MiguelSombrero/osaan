import { keepPreviousData, useQueryClient } from '@tanstack/react-query';
import {
  getGetWaitingSkillsQueryKey,
  useApproveSkill as useGeneratedApproveSkill,
  useCreateSkill as useGeneratedCreateSkill,
  useDeleteSkill as useGeneratedDeleteSkill,
  useGetWaitingSkills,
  useRejectSkill as useGeneratedRejectSkill,
} from '@/api/generated/admin-skills/admin-skills';
import { getGetSkillsQueryKey, useGetSkills } from '@/api/generated/skills/skills';
import type { GetSkillsParams } from '@/api/generated/skills/skills.schemas';

export function useSkills(params: GetSkillsParams, searchPending: boolean) {
  // The page resets before the new debounced term arrives. Keep the current rows through both.
  return useGetSkills(params, {
    query: { enabled: !searchPending, placeholderData: keepPreviousData },
  });
}

export function useWaitingSkills(page: number, size: number, enabled = true) {
  return useGetWaitingSkills(
    { page, size },
    { query: { enabled, placeholderData: keepPreviousData } }
  );
}

/** Both lists: a skill is on the Skills page and, while it waits, among the suggested ones. */
function useInvalidateSkills() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: getGetSkillsQueryKey() }),
      queryClient.invalidateQueries({ queryKey: getGetWaitingSkillsQueryKey() }),
    ]);
}

export function useCreateSkill() {
  return useGeneratedCreateSkill({ mutation: { onSuccess: useInvalidateSkills() } });
}

export function useDeleteSkill() {
  return useGeneratedDeleteSkill({ mutation: { onSuccess: useInvalidateSkills() } });
}

// After a failure too: another admin's decision is one of the reasons, and it changed the lists
export function useApproveSkill() {
  return useGeneratedApproveSkill({ mutation: { onSettled: useInvalidateSkills() } });
}

export function useRejectSkill() {
  return useGeneratedRejectSkill({ mutation: { onSettled: useInvalidateSkills() } });
}
