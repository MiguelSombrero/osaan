package com.github.miguelsombrero.osaan.project_service.application;

import com.github.miguelsombrero.osaan.core.exception.ResourceNotFoundException;
import com.github.miguelsombrero.osaan.project_service.domain.Allocation;
import com.github.miguelsombrero.osaan.project_service.domain.Candidate;
import com.github.miguelsombrero.osaan.project_service.domain.Member;
import com.github.miguelsombrero.osaan.project_service.domain.ProjectRepository;
import com.github.miguelsombrero.osaan.project_service.domain.StaffingRepository;
import com.github.miguelsombrero.osaan.project_service.domain.TeamMatching;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class TeamService {

    private final ProjectRepository projects;
    private final StaffingRepository staffing;
    private final DemandService demands;
    private final CompetenceDirectory competences;
    private final EmployeeDirectory employees;

    /** Teams of people who are not in the project yet. */
    public DemandTeams find(UUID projectId, String ownerSubject, UUID demandId) {
        Set<UUID> members = projects.find(projectId, ownerSubject)
                .orElseThrow(() -> new ResourceNotFoundException("Project not found"))
                .members().stream().map(Member::employeeId).collect(Collectors.toSet());
        NamedDemand demand = demands.list(projectId, ownerSubject).stream()
                .filter(each -> each.demand().id().equals(demandId))
                .findFirst()
                .orElseThrow(() -> new ResourceNotFoundException("The project has no such demand"));

        Map<UUID, Map<UUID, Integer>> ratings = competences.holders(demand.demand().terms().competences());
        List<UUID> outsiders = ratings.keySet().stream().filter(id -> !members.contains(id)).toList();
        // A rating can outlive its employee; someone without a name is left out
        List<Person> people = employees.find(outsiders);
        Map<UUID, Integer> allocated = staffing.allocatedTotals(people.stream().map(Person::id).toList());
        List<Candidate> candidates = people.stream()
                .map(person -> new Candidate(person.id(), person.firstName(), person.lastName(),
                        Allocation.FULL - allocated.getOrDefault(person.id(), 0), ratings.get(person.id())))
                .toList();

        return new DemandTeams(demand, TeamMatching.find(demand.demand().terms(), candidates));
    }
}
