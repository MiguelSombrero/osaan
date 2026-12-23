'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useGetEmployeeCompetences } from '@/api/generated/competences/competences';
import { useFindEmployeesByName } from '@/api/generated/employees/employees';
import {
  getAvailabilityQueryKey, getGetDemandTeamsQueryKey, getGetProjectQueryKey, getListProjectsQueryKey,
  useAddMember, useAddTeam, useAvailability, useChangeAllocation, useRemoveMember,
} from '@/api/generated/projects/projects';
import type { EmployeeDirectoryEntry } from '@/api/generated/employees/employees.schemas';
import { isCompetence } from '@/types/api';
import { useDebounce } from './use-debounce';

export type ProjectCandidate = Required<Pick<EmployeeDirectoryEntry, 'id' | 'firstName' | 'lastName' | 'email'>>;

export function useProjectCandidates(input: string) {
  const name = input.trim();
  const search = useDebounce(name, 180);
  const query = useFindEmployeesByName({ name: search }, {
    query: {
      enabled: !!name && name === search,
      select: (people) => people.filter((person): person is ProjectCandidate =>
        !!person.id && !!person.firstName && !!person.lastName && !!person.email),
    },
  });
  return { ...query, data: name === search ? query.data : undefined, waiting: !!name && search !== name };
}

export function useProjectSkills(employeeIds: string[]) {
  return useGetEmployeeCompetences({ employeeIds }, {
    query: {
      enabled: employeeIds.length > 0,
      select: (profiles) => new Map(profiles.map((profile) => [
        profile.employeeId, (profile.competences ?? []).filter(isCompetence),
      ])),
    },
  });
}

export function useProjectAvailability(employeeIds: string[]) {
  return useAvailability({ employeeIds }, {
    query: {
      enabled: employeeIds.length > 0,
      select: (people) => new Map(people.map(({ employeeId, free }) => [employeeId, free])),
    },
  });
}

export function useProjectStaffing(id: string) {
  const client = useQueryClient();
  async function refresh() {
    await Promise.all([
      client.invalidateQueries({ queryKey: getGetProjectQueryKey(id) }),
      client.invalidateQueries({ queryKey: getListProjectsQueryKey() }),
      client.invalidateQueries({ queryKey: getAvailabilityQueryKey() }),
      client.invalidateQueries({ queryKey: getGetDemandTeamsQueryKey(id) }),
    ]);
  }
  const options = { mutation: { onSuccess: refresh } };
  return {
    add: useAddMember(options),
    addTeam: useAddTeam(options),
    change: useChangeAllocation(options),
    remove: useRemoveMember(options),
    refreshProject: () => client.invalidateQueries({ queryKey: getGetProjectQueryKey(id) }),
    refresh,
  };
}
