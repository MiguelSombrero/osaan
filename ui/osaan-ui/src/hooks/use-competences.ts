'use client';

import { useQueryClient } from '@tanstack/react-query';
import {
  getGetOwnRatingHistoryQueryKey,
  getGetProfileQueryKey,
  useCreateCompetences,
  useDeleteCompetence as useGeneratedDeleteCompetence,
  useGetColleagueProfile,
  useGetOwnRatingHistory,
  useGetProfile,
  useGetRatingHistory,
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

/** How the signed-in user's own ratings have changed */
function useOwnRatingHistory() {
  return useGetOwnRatingHistory();
}

/** A colleague's rating history, which only a manager may ask for */
function useColleagueRatingHistory(employeeId: string, enabled: boolean) {
  return useGetRatingHistory(employeeId, { query: { enabled } });
}

function useInvalidateProfile() {
  const queryClient = useQueryClient();
  return () => {
    // Reset, not invalidated: an old history must not show while the new one is read. A manager's
    // own history is cached under their colleague address too, so every history goes.
    void queryClient.resetQueries({
      predicate: ({ queryKey }) =>
        queryKey[0] === getGetOwnRatingHistoryQueryKey()[0] || String(queryKey[0]).endsWith('/history'),
    });
    return queryClient.invalidateQueries({ queryKey: getGetProfileQueryKey() });
  };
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

export { useColleagueProfile, useColleagueRatingHistory, useOwnRatingHistory, useCompetences, useRecentRatings, useSaveCompetences, useDeleteCompetence, useUpdateCompetenceRating };
