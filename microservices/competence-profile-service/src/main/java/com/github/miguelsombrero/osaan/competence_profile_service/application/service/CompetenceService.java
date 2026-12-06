package com.github.miguelsombrero.osaan.competence_profile_service.application.service;

import com.github.miguelsombrero.osaan.competence_profile_service.application.model.CompetenceDetail;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.CompetenceProfile;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.Employee;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.EmployeeSearchResult;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.Skill;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.CompetenceDirectoryPort;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.ManageCompetencesPort;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.CompetenceEventPublisher;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.Competence;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.repository.CompetenceRepository;
import com.github.miguelsombrero.osaan.core.event.CompetenceRatedEvent;
import com.github.miguelsombrero.osaan.core.exception.ResourceNotFoundException;
import com.github.miguelsombrero.osaan.core.security.AuthenticatedUser;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
class CompetenceService implements ManageCompetencesPort {

    private final CompetenceRepository repository;
    private final CompetenceDirectoryPort integration;
    private final CompetenceEventPublisher producer;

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

        // The rating each skill had before, for the skills the employee already has
        Map<UUID, Integer> previousRatings = new HashMap<>();
        List<Competence> toSave = competences.stream()
                .map(c -> {
                    UUID id = repository.findByEmployeeIdAndSkillId(employeeId, c.getSkillId())
                            .map(existing -> {
                                previousRatings.put(existing.getSkillId(), existing.getRating());
                                return existing.getId();
                            })
                            .orElse(null);
                    return new Competence(id, employeeId, c.getSkillId(), c.getRating());
                })
                .toList();

        // Saved and committed here, so every event below describes data that is there
        List<Competence> savedCompetences = repository.saveAll(toSave);

        savedCompetences.stream()
                .filter(c -> !Integer.valueOf(c.getRating()).equals(previousRatings.get(c.getSkillId())))
                .forEach(c -> {
                    Skill skill = skills.stream()
                            .filter(s -> s.getId().equals(c.getSkillId()))
                            .findFirst()
                            .orElseThrow();
                    publishRated(employee, skill, previousRatings.get(c.getSkillId()), c.getRating());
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
        if (competence.getRating() == rating) {
            return competence;
        }
        // Looked up before saving: an outage then fails the request while nothing has changed
        Optional<Skill> skill = integration.findSkillById(competence.getSkillId());
        int previousRating = competence.getRating();

        competence.setRating(rating);
        Competence saved = repository.save(competence);

        // A deleted skill's competences stay until its SkillDeletedEvent is handled
        skill.ifPresentOrElse(
                s -> publishRated(employee, s, previousRating, saved.getRating()),
                () -> log.warn("Competence {} was rated without an event: its skill {} is gone",
                        competenceId, competence.getSkillId()));
        return saved;
    }

    @Override
    public void removeCompetencesOfSkill(UUID skillId) {
        log.info("Removing the competences of deleted skill {}", skillId);
        repository.deleteBySkillId(skillId);
    }

    @Override
    public List<EmployeeSearchResult> searchBySkillAndRating(String skillName, Optional<Integer> minRating) {
        Optional<Skill> match = integration.findSkillByName(skillName);
        if (match.isEmpty()) {
            return List.of();
        }
        Skill skill = match.get();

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

    /**
     * Best effort: the competence is already saved, so a failed publish is logged, with what was
     * lost, and does not fail the request. There is no outbox.
     */
    private void publishRated(Employee employee, Skill skill, Integer previousRating, int rating) {
        CompetenceRatedEvent event = new CompetenceRatedEvent(
                UUID.randomUUID(),
                Instant.now(),
                employee.getId(),
                employee.getFirstName(),
                employee.getLastName(),
                employee.getEmail(),
                skill.getId(),
                skill.getName(),
                previousRating,
                rating);
        try {
            producer.publishCompetenceRated(event);
        } catch (RuntimeException e) {
            log.error("Lost CompetenceRatedEvent: the competence in skill {} of employee {} was saved with rating {}"
                            + " (previously {}), but subscribers were not notified: {}",
                    skill.getId(), employee.getId(), rating, previousRating, event, e);
        }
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
