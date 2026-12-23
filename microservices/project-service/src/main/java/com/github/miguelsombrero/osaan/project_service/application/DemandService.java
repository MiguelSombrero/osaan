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

import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class DemandService {

    private final ProjectRepository projects;
    private final DemandRepository repository;
    private final DemandSaving saving;
    private final SkillCatalog catalog;

    public NamedDemand save(UUID projectId, String ownerSubject, DemandTerms terms) {
        requireOwned(projectId, ownerSubject);
        Set<UUID> skillIds = skillIds(terms);
        Map<UUID, String> names = catalog.names(skillIds);
        if (!names.keySet().containsAll(skillIds)) {
            throw new UnknownSkillException();
        }
        return new NamedDemand(saving.save(projectId, ownerSubject, terms), names);
    }

    /** A demand with a skill that is no longer in the catalog is removed here: nobody could meet it. */
    public Optional<NamedDemand> find(UUID projectId, String ownerSubject) {
        requireOwned(projectId, ownerSubject);
        Optional<Demand> found = repository.find(projectId);
        if (found.isEmpty()) {
            return Optional.empty();
        }
        Demand demand = found.get();
        Set<UUID> skillIds = skillIds(demand.terms());
        Map<UUID, String> names = catalog.names(skillIds);
        if (!names.keySet().containsAll(skillIds)) {
            repository.remove(projectId, demand.id());
            return Optional.empty();
        }
        return Optional.of(new NamedDemand(demand, names));
    }

    public void remove(UUID projectId, String ownerSubject) {
        requireOwned(projectId, ownerSubject);
        if (!repository.remove(projectId)) {
            throw new ResourceNotFoundException("The project has no demand");
        }
    }

    private void requireOwned(UUID projectId, String ownerSubject) {
        if (projects.find(projectId, ownerSubject).isEmpty()) {
            throw new ResourceNotFoundException("Project not found");
        }
    }

    private static Set<UUID> skillIds(DemandTerms terms) {
        return terms.competences().stream()
                .map(RequiredCompetence::skillId)
                .collect(Collectors.toSet());
    }
}
