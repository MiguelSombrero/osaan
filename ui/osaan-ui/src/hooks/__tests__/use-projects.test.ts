import { useQueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { getGetProjectQueryKey } from '@/api/generated/projects/projects';
import { getCreateProjectMockHandler, getListProjectsMockHandler } from '@/api/generated/projects/projects.msw';
import type { ProjectResponse } from '@/api/generated/projects/projects.schemas';
import { useCreateProject, useProjects } from '@/hooks/use-projects';
import { server } from '@/test/mocks/server';
import { act, Providers, renderHook, waitFor } from '@/test/renderWithProviders';

describe('useCreateProject', () => {
  it('primes the detail cache and refreshes the list on creation', async () => {
    const project = {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
      name: 'Käyttöliittymä',
      memberCount: 0,
      members: [],
    };
    let projects: ProjectResponse[] = [];
    const read = vi.fn(() => projects);
    server.use(
      getListProjectsMockHandler(read),
      getCreateProjectMockHandler(() => {
        projects = [project];
        return project;
      }),
    );
    const { result } = renderHook(
      () => ({ list: useProjects(), create: useCreateProject(), client: useQueryClient() }),
      { wrapper: Providers },
    );
    await waitFor(() => expect(result.current.list.data).toEqual([]));

    await act(async () => {
      await result.current.create.mutateAsync({ data: { name: project.name } });
    });

    expect(result.current.client.getQueryData(getGetProjectQueryKey(project.id))).toEqual(project);
    await waitFor(() => expect(result.current.list.data).toEqual([project]));
    expect(read).toHaveBeenCalledTimes(2);
  });
});
