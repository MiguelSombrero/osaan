'use client';

import { useQueryClient } from '@tanstack/react-query';
import {
  getGetProfileQueryKey,
  useCreateCompetences,
  useDeleteCompetence as useGeneratedDeleteCompetence,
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

export { useCompetences, useRecentRatings, useSaveCompetences, useDeleteCompetence, useUpdateCompetenceRating };
