package com.github.miguelsombrero.osaan.project_service.application;

import com.github.miguelsombrero.osaan.core.exception.ResourceNotFoundException;
import com.github.miguelsombrero.osaan.project_service.domain.Demand;
import com.github.miguelsombrero.osaan.project_service.domain.DemandRepository;
import com.github.miguelsombrero.osaan.project_service.domain.DemandTerms;
import com.github.miguelsombrero.osaan.project_service.domain.ProjectRepository;
import com.github.miguelsombrero.osaan.project_service.domain.RequiredCompetence;
import com.github.miguelsombrero.osaan.project_service.domain.UnknownSkillException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;

@Service
@RequiredArgsConstructor
public class DemandService {

    private final ProjectRepository projects;
    private final DemandRepository repository;
    private final DemandAdding adding;
    private final SkillCatalog catalog;

    public NamedDemand add(UUID projectId, String ownerSubject, DemandTerms terms) {
        requireOwned(projectId, ownerSubject);
        Set<UUID> skillIds = skillIds(Stream.of(terms));
        Map<UUID, String> names = catalog.names(skillIds);
        if (!names.keySet().containsAll(skillIds)) {
            throw new UnknownSkillException();
        }
        return new NamedDemand(adding.add(projectId, ownerSubject, terms), names);
    }

    /** A demand with a skill that is no longer in the catalog is removed here: nobody could meet it. */
    public List<NamedDemand> list(UUID projectId, String ownerSubject) {
        requireOwned(projectId, ownerSubject);
        List<Demand> demands = repository.findByProject(projectId);
        if (demands.isEmpty()) {
            return List.of();
        }
        Map<UUID, String> names = catalog.names(skillIds(demands.stream().map(Demand::terms)));
        Map<Boolean, List<Demand>> byExistence = demands.stream().collect(Collectors.partitioningBy(
                demand -> names.keySet().containsAll(skillIds(Stream.of(demand.terms())))));
        byExistence.get(false).forEach(demand -> repository.remove(projectId, demand.id()));
        return byExistence.get(true).stream().map(demand -> new NamedDemand(demand, names)).toList();
    }

    public void remove(UUID projectId, String ownerSubject, UUID demandId) {
        requireOwned(projectId, ownerSubject);
        if (!repository.remove(projectId, demandId)) {
            throw new ResourceNotFoundException("The project has no such demand");
        }
    }

    private void requireOwned(UUID projectId, String ownerSubject) {
        if (projects.find(projectId, ownerSubject).isEmpty()) {
            throw new ResourceNotFoundException("Project not found");
        }
    }

    private static Set<UUID> skillIds(Stream<DemandTerms> terms) {
        return terms.flatMap(each -> each.competences().stream())
                .map(RequiredCompetence::skillId)
                .collect(Collectors.toSet());
    }
}
