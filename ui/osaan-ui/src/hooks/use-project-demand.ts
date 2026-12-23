'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import {
  getGetDemandQueryKey, getGetDemandTeamsQueryKey,
  useGetDemand, useGetDemandTeams, useNarrowDemand, useRemoveDemand, useSaveDemand,
} from '@/api/generated/projects/projects';

export function useProjectDemand(projectId: string) {
  const client = useQueryClient();
  const key = getGetDemandQueryKey(projectId);
  return {
    query: useGetDemand(projectId),
    save: useSaveDemand({ mutation: { onSuccess: (demand) => client.setQueryData(key, { demand }) } }),
    narrow: useNarrowDemand({ mutation: { onSuccess: (demand) => client.setQueryData(key, { demand }) } }),
    remove: useRemoveDemand({ mutation: { onSuccess: () => client.setQueryData(key, { demand: null }) } }),
  };
}

export function useDemandTeams(projectId: string, demandId: string | undefined) {
  const client = useQueryClient();
  // The demand's id is in the key: a saved demand is a new one, whose teams the old ones are not
  const query = useGetDemandTeams(projectId, {
    query: { queryKey: [...getGetDemandTeamsQueryKey(projectId), demandId], enabled: !!demandId },
  });
  const gone = query.error?.status === 404;
  useEffect(() => {
    if (gone) void client.invalidateQueries({ queryKey: getGetDemandQueryKey(projectId) });
  }, [client, gone, projectId]);
  return query;
}
