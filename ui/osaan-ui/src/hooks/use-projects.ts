'use client';

import { useQueryClient } from '@tanstack/react-query';
import {
  getAvailabilityQueryKey,
  getGetProjectQueryKey,
  getListProjectsQueryKey,
  useCreateProject as useGeneratedCreateProject,
  useDeleteProject as useGeneratedDeleteProject,
  useEditProject as useGeneratedEditProject,
  useGetProject,
  useListProjects,
} from '@/api/generated/projects/projects';

export function useProjects() {
  return useListProjects();
}

export function useProject(id: string) {
  return useGetProject(id);
}

export function useCreateProject() {
  const queryClient = useQueryClient();
  return useGeneratedCreateProject({
    mutation: {
      onSuccess: (project) => {
        queryClient.setQueryData(getGetProjectQueryKey(project.id), project);
        void queryClient.invalidateQueries({ queryKey: getListProjectsQueryKey() });
      },
    },
  });
}


export function useEditProject() {
  const client = useQueryClient();
  return useGeneratedEditProject({
    mutation: {
      onSuccess: (project) => {
        client.setQueryData(getGetProjectQueryKey(project.id), project);
        void client.invalidateQueries({ queryKey: getListProjectsQueryKey() });
      },
    },
  });
}

export function useDeleteProject() {
  const client = useQueryClient();
  return useGeneratedDeleteProject({
    mutation: {
      onSuccess: () => {
        void client.invalidateQueries({ queryKey: getListProjectsQueryKey() });
        void client.invalidateQueries({ queryKey: getAvailabilityQueryKey() });
      },
    },
  });
}
