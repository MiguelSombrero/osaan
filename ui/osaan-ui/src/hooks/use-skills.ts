'use client';

import { useCallback } from 'react';
import { keepPreviousData, useQueryClient, type QueryClient } from '@tanstack/react-query';
import {
  getGetSkillByNameQueryKey,
  getGetSkillByNameQueryOptions,
  getGetSkillsQueryKey,
  useAddSkill as useGeneratedAddSkill,
  useGetSkillByName,
  useGetSkills,
} from '@/api/generated/skills/skills';
import type { GetSkillsParams } from '@/api/generated/skills/skills.schemas';

export function useSkills(params: GetSkillsParams, keepPage = false) {
  return useGetSkills(params, { query: { placeholderData: keepPage ? keepPreviousData : undefined } });
}

/** Whether a skill has exactly this name, which the paged, partial search cannot tell. 404 means none. */
export function useSkillByName(name: string, enabled: boolean) {
  return useGetSkillByName({ name }, { query: { enabled } });
}

function invalidateSkills(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: getGetSkillsQueryKey() }),
    queryClient.invalidateQueries({ queryKey: getGetSkillByNameQueryKey() }),
  ]);
}

export function useAddSkill() {
  const queryClient = useQueryClient();
  // Settled, not succeeded: a 409 also means that the catalogue is not what the page shows
  return useGeneratedAddSkill({ mutation: { onSettled: () => void invalidateSkills(queryClient) } });
}

/** Reads the skill of this name from the service, not from the cache */
export function useFindSkill() {
  const queryClient = useQueryClient();
  return useCallback(
    (name: string) => queryClient.fetchQuery({ ...getGetSkillByNameQueryOptions({ name }), staleTime: 0 }),
    [queryClient]
  );
}

export function useInvalidateSkills() {
  const queryClient = useQueryClient();
  return useCallback(() => invalidateSkills(queryClient), [queryClient]);
}
