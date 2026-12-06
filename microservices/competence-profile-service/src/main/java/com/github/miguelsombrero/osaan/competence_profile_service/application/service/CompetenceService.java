package com.github.miguelsombrero.osaan.competence_profile_service.application.service;

import com.github.miguelsombrero.osaan.competence_profile_service.application.model.CompetenceDetail;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.CompetenceProfile;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.Employee;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.EmployeeSearchResult;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.Skill;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.CompetenceDirectoryPort;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.ManageCompetencesPort;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.SkillEventPublisher;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.Competence;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.repository.CompetenceRepository;
import com.github.miguelsombrero.osaan.core.event.SkillCreatedEvent;
import com.github.miguelsombrero.osaan.core.exception.ResourceNotFoundException;
import com.github.miguelsombrero.osaan.core.security.AuthenticatedUser;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
class CompetenceService implements ManageCompetencesPort {

    private final CompetenceRepository repository;
    private final CompetenceDirectoryPort integration;
    private final SkillEventPublisher producer;

    @Override
    public List<Competence> saveCompetences(AuthenticatedUser user, List<Competence> requested) {
        // A skill listed twice is saved once, with the rating listed last
        List<Competence> competences = List.copyOf(requested.stream()
                .collect(Collectors.toMap(Competence::getSkillId, c -> c, (first, last) -> last, LinkedHashMap::new))
                .values());
        Employee employee = resolveOrCreateEmployee(user);
        UUID employeeId = employee.getId();

        List<Skill> skills = competences.stream()
                .map(c -> integration.findSkillById(c.getSkillId())
                        .orElseThrow(() -> new ResourceNotFoundException("Skill not found")))
                .toList();

        List<Competence> toSave = competences.stream()
                .map(c -> {
                    UUID id = repository.findByEmployeeIdAndSkillId(employeeId, c.getSkillId())
                            .map(Competence::getId)
                            .orElse(null);
                    return new Competence(id, employeeId, c.getSkillId(), c.getRating());
                })
                .toList();

        List<Competence> savedCompetences = repository.saveAll(toSave);

        savedCompetences.forEach(c -> {
            String skillName = skills.stream()
                    .filter(s -> s.getId().equals(c.getSkillId()))
                    .findFirst()
                    .map(Skill::getName)
                    .orElseThrow();

            producer.publishSkillCreatedEvent(new SkillCreatedEvent(
                    skillName,
                    c.getRating(),
                    employee.getFirstName(),
                    employee.getLastName(),
                    employee.getEmail()));
        });

        return savedCompetences;
    }

    @Override
    public CompetenceProfile getProfile(AuthenticatedUser user) {
        Optional<Employee> employee = integration.getEmployeeByKeycloakId(user.keycloakId());

        if (employee.isEmpty()) {
            return new CompetenceProfile(null, List.of());
        }

        UUID employeeId = employee.get().getId();

        // A deleted skill's competences stay until its SkillDeletedEvent is handled
        List<CompetenceDetail> competences = repository.findByEmployeeId(employeeId).stream()
                .flatMap(c -> integration.findSkillById(c.getSkillId())
                        .map(skill -> new CompetenceDetail(c.getId(), skill.getName(), c.getRating()))
                        .stream())
                .toList();

        return new CompetenceProfile(employee.get(), competences);
    }

    @Override
    public void deleteCompetence(AuthenticatedUser user, UUID competenceId) {
        Employee employee = requireEmployee(user);
        Competence competence = repository.findById(competenceId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        if (!competence.getEmployeeId().equals(employee.getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
        repository.delete(competence);
    }

    @Override
    public Competence updateCompetenceRating(AuthenticatedUser user, UUID competenceId, int rating) {
        Employee employee = requireEmployee(user);
        Competence competence = repository.findById(competenceId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        if (!competence.getEmployeeId().equals(employee.getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
        competence.setRating(rating);
        return repository.save(competence);
    }

    @Override
    public void removeCompetencesOfSkill(UUID skillId) {
        log.info("Removing the competences of deleted skill {}", skillId);
        repository.deleteBySkillId(skillId);
    }

    @Override
    public List<EmployeeSearchResult> searchBySkillAndRating(String skillName, Optional<Integer> minRating) {
        Skill skill;
        try {
            skill = integration.findSkillByName(skillName);
        } catch (ResponseStatusException e) {
            if (e.getStatusCode().value() == 404) {
                return List.of();
            }
            throw e;
        }

        List<Competence> profiles = minRating
                .map(rating -> repository.findBySkillIdAndRatingGreaterThanEqual(skill.getId(), rating))
                .orElseGet(() -> repository.findBySkillId(skill.getId()));

        List<Employee> employees = integration.getEmployees(
                profiles.stream().map(Competence::getEmployeeId).toList()
        );

        return employees.stream()
                .map(employee -> {
                    int rating = profiles.stream()
                            .filter(c -> c.getEmployeeId().equals(employee.getId()))
                            .findFirst()
                            .map(Competence::getRating)
                            .orElse(0);

                    EmployeeSearchResult.MatchedSkill matchedSkill =
                            new EmployeeSearchResult.MatchedSkill(skill.getId(), skill.getName(), rating);

                    return new EmployeeSearchResult(
                            employee.getId(),
                            employee.getFirstName(),
                            employee.getLastName(),
                            employee.getEmail(),
                            List.of(matchedSkill)
                    );
                })
                .toList();
    }

    private Employee resolveOrCreateEmployee(AuthenticatedUser user) {
        return integration.getEmployeeByKeycloakId(user.keycloakId())
                .orElseGet(() -> {
                    log.info("Creating new employee for Keycloak user {}", user.keycloakId());
                    return integration.createEmployee(user);
                });
    }

    private Employee requireEmployee(AuthenticatedUser user) {
        return integration.getEmployeeByKeycloakId(user.keycloakId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }
}
