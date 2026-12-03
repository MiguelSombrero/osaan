'use client';

import { useQueryClient } from '@tanstack/react-query';
import {
  getGetProfileQueryKey,
  useCreateCompetences,
  useDeleteCompetence as useGeneratedDeleteCompetence,
  useGetProfile,
  useUpdateCompetenceRating as useGeneratedUpdateCompetenceRating,
} from '@/api/generated/competences/competences';
import type { CreateCompetence } from '@/api/generated/competences/competences.schemas';

/**
 * The generated competence hooks bound to the signed-in employee. A write refreshes the
 * profile; the generated hooks leave that to the caller.
 */
function useCompetences(employeeId: string | undefined) {
  return useGetProfile(employeeId ?? '', { query: { enabled: !!employeeId } });
}

function useInvalidateProfile(employeeId: string | undefined) {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: getGetProfileQueryKey(employeeId ?? '') });
}

function useSaveCompetences(employeeId: string | undefined) {
  const invalidateProfile = useInvalidateProfile(employeeId);
  const mutation = useCreateCompetences({ mutation: { onSuccess: invalidateProfile } });
  return {
    ...mutation,
    mutate: (competences: CreateCompetence[]) => mutation.mutate({ employeeId: employeeId!, data: competences }),
    mutateAsync: (competences: CreateCompetence[]) =>
      mutation.mutateAsync({ employeeId: employeeId!, data: competences }),
  };
}

function useDeleteCompetence(employeeId: string | undefined) {
  const invalidateProfile = useInvalidateProfile(employeeId);
  const mutation = useGeneratedDeleteCompetence({ mutation: { onSuccess: invalidateProfile } });
  return {
    ...mutation,
    mutate: (competenceId: string) => mutation.mutate({ employeeId: employeeId!, id: competenceId }),
  };
}

function useUpdateCompetenceRating(employeeId: string | undefined) {
  const invalidateProfile = useInvalidateProfile(employeeId);
  const mutation = useGeneratedUpdateCompetenceRating({ mutation: { onSuccess: invalidateProfile } });
  return {
    ...mutation,
    mutate: (
      { competenceId, rating }: { competenceId: string; rating: number },
      options?: Parameters<typeof mutation.mutate>[1]
    ) => mutation.mutate({ employeeId: employeeId!, id: competenceId, data: { rating } }, options),
  };
}

export { useCompetences, useSaveCompetences, useDeleteCompetence, useUpdateCompetenceRating };
