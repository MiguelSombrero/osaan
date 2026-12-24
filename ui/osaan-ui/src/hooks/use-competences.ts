'use client';

import { useQueryClient } from '@tanstack/react-query';
import {
  getGetProfileQueryKey,
  useCreateCompetences,
  useDeleteCompetence as useGeneratedDeleteCompetence,
  useGetColleagueProfile,
  useGetProfile,
  useGetRecentRatings,
  useUpdateCompetenceRating as useGeneratedUpdateCompetenceRating,
} from '@/api/generated/competences/competences';

/**
 * The generated competence hooks for the signed-in user's own profile; the BFF takes the user
 * from the session. A write refreshes the profile; the generated hooks leave that to the caller.
 */
function useCompetences() {
  return useGetProfile();
}

/** A colleague's profile; `enabled` is false for an address that is no id */
function useColleagueProfile(employeeId: string, enabled: boolean) {
  return useGetColleagueProfile(employeeId, { query: { enabled } });
}

function useInvalidateProfile() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: getGetProfileQueryKey() });
}

function useSaveCompetences() {
  return useCreateCompetences({ mutation: { onSuccess: useInvalidateProfile() } });
}

function useDeleteCompetence() {
  return useGeneratedDeleteCompetence({ mutation: { onSuccess: useInvalidateProfile() } });
}

function useUpdateCompetenceRating() {
  return useGeneratedUpdateCompetenceRating({ mutation: { onSuccess: useInvalidateProfile() } });
}

function useRecentRatings() {
  return useGetRecentRatings();
}

export { useColleagueProfile, useCompetences, useRecentRatings, useSaveCompetences, useDeleteCompetence, useUpdateCompetenceRating };
