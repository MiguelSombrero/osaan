'use client';

import { useQueryClient } from '@tanstack/react-query';
import {
  getGetProjectQueryKey,
  getListProjectsQueryKey,
  useCreateProject as useGeneratedCreateProject,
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
