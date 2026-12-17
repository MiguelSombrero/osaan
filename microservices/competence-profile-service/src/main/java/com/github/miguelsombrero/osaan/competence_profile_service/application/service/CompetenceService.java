package com.github.miguelsombrero.osaan.competence_profile_service.application.service;

import com.github.miguelsombrero.osaan.competence_profile_service.application.model.CompetenceDetail;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.CompetenceProfile;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.Employee;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.EmployeeSearchResult;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.Skill;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.CompetenceDirectoryPort;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.ManageCompetencesPort;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.CompetenceEventPublisher;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.RecentRating;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.Competence;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.RatedCompetence;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.SkillCondition;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.repository.CompetenceRepository;
import com.github.miguelsombrero.osaan.core.event.CompetenceRatedEvent;
import com.github.miguelsombrero.osaan.core.exception.ForbiddenException;
import com.github.miguelsombrero.osaan.core.exception.ResourceNotFoundException;
import com.github.miguelsombrero.osaan.core.security.AuthenticatedUser;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.text.Collator;
import java.time.Instant;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;

@Slf4j
@Service
@RequiredArgsConstructor
class CompetenceService implements ManageCompetencesPort {

    private static final int RECENT_RATINGS = 7;
    private static final int MAX_CONDITIONS = 5;
    private static final int SHOWN_SKILLS = 10;
    // Names are ordered as a Finnish reader does: ä and ö after z, case ignored first
    private static final Collator FINNISH = Collator.getInstance(Locale.of("fi"));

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

        Map<UUID, Skill> skills = skillsById(competences.stream().map(Competence::getSkillId).toList());
        if (skills.size() < competences.size()) {
            throw new ResourceNotFoundException("Skill not found");
        }

        // The employee's competences are read once: they hold the rating each skill had before
        Map<UUID, Competence> existing = repository.findByEmployeeId(employeeId).stream()
                .collect(Collectors.toMap(Competence::getSkillId, c -> c));
        List<Competence> toSave = competences.stream()
                .map(c -> new Competence(
                        Optional.ofNullable(existing.get(c.getSkillId())).map(Competence::getId).orElse(null),
                        employeeId, c.getSkillId(), c.getRating()))
                .toList();

        // Saved and committed here, so every event below describes data that is there
        List<Competence> committed = repository.saveAll(toSave);
        Set<UUID> deleted = skillsDeletedSince(skills.keySet());
        committed.stream()
                .filter(c -> deleted.contains(c.getSkillId()))
                .forEach(this::removeOrphan);
        List<Competence> savedCompetences = committed.stream()
                .filter(c -> !deleted.contains(c.getSkillId()))
                .toList();

        savedCompetences.forEach(c -> {
            Integer previousRating = Optional.ofNullable(existing.get(c.getSkillId()))
                    .map(Competence::getRating).orElse(null);
            if (!Integer.valueOf(c.getRating()).equals(previousRating)) {
                publishRated(employee, skills.get(c.getSkillId()), previousRating, c.getRating());
            }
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

        List<Competence> stored = repository.findByEmployeeId(employeeId);
        Map<UUID, Skill> skills = skillsById(stored.stream().map(Competence::getSkillId).toList());
        // A skill the catalog no longer has was deleted. A competence its SkillDeletedEvent has not
        // removed, or could not have, is removed here
        stored.stream()
                .filter(c -> !skills.containsKey(c.getSkillId()))
                .forEach(this::removeOrphan);
        List<CompetenceDetail> competences = stored.stream()
                .filter(c -> skills.containsKey(c.getSkillId()))
                .map(c -> new CompetenceDetail(c.getId(), skills.get(c.getSkillId()).getName(), c.getRating()))
                .toList();

        return new CompetenceProfile(employee.get(), competences);
    }

    @Override
    public List<RecentRating> getRecentRatings(AuthenticatedUser user) {
        UUID callerId = integration.getEmployeeByKeycloakId(user.keycloakId()).map(Employee::getId).orElse(null);
        List<RatedCompetence> latest = repository.findLatestRated(callerId, RECENT_RATINGS);
        if (latest.isEmpty()) {
            return List.of();
        }

        Map<UUID, Skill> skills = skillsById(latest.stream().map(RatedCompetence::skillId).toList());
        Map<UUID, Employee> employees = integration
                .getEmployees(latest.stream().map(RatedCompetence::employeeId).distinct().toList())
                .stream()
                .collect(Collectors.toMap(Employee::getId, e -> e));

        // A deleted skill or employee can have left its competence behind; it has no name to show
        return latest.stream()
                .filter(c -> skills.containsKey(c.skillId()) && employees.containsKey(c.employeeId()))
                .map(c -> {
                    Employee employee = employees.get(c.employeeId());
                    return new RecentRating(employee.getId(), employee.getFirstName(), employee.getLastName(),
                            c.skillId(), skills.get(c.skillId()).getName(), c.rating(), c.ratedAt());
                })
                .toList();
    }

    @Override
    public void deleteCompetence(AuthenticatedUser user, UUID competenceId) {
        Employee employee = requireEmployee(user);
        Competence competence = repository.findById(competenceId)
                .orElseThrow(() -> new ResourceNotFoundException("Competence not found"));
        if (!competence.getEmployeeId().equals(employee.getId())) {
            throw new ForbiddenException("Competence " + competenceId + " belongs to another employee");
        }
        repository.delete(competence);
    }

    @Override
    public Competence updateCompetenceRating(AuthenticatedUser user, UUID competenceId, int rating) {
        Employee employee = requireEmployee(user);
        Competence competence = repository.findById(competenceId)
                .orElseThrow(() -> new ResourceNotFoundException("Competence not found"));
        if (!competence.getEmployeeId().equals(employee.getId())) {
            throw new ForbiddenException("Competence " + competenceId + " belongs to another employee");
        }
        if (competence.getRating() == rating) {
            return competence;
        }
        // Looked up before saving: an outage then fails the request while nothing has changed
        Optional<Skill> skill = integration.findSkillById(competence.getSkillId());
        if (skill.isEmpty()) {
            removeOrphan(competence);
            throw new ResourceNotFoundException("Skill not found");
        }
        int previousRating = competence.getRating();

        competence.setRating(rating);
        Competence saved = repository.save(competence);

        publishRated(employee, skill.get(), previousRating, saved.getRating());
        return saved;
    }

    @Override
    public void removeCompetencesOfSkill(UUID skillId) {
        log.info("Removing the competences of deleted skill {}", skillId);
        repository.deleteBySkillId(skillId);
    }

    @Override
    public List<EmployeeSearchResult> search(List<SkillCondition> conditions) {
        requireValid(conditions);

        List<Competence> competences = repository.findOfEmployeesMeeting(conditions);
        if (competences.isEmpty()) {
            return List.of();
        }

        Map<UUID, Skill> skills = skillsById(competences.stream().map(Competence::getSkillId).distinct().toList());
        // A condition's skill the catalog no longer has was deleted, and nobody can meet it any more
        if (!conditions.stream().allMatch(c -> skills.containsKey(c.skillId()))) {
            return List.of();
        }

        Map<UUID, List<Competence>> byEmployee = competences.stream()
                .collect(Collectors.groupingBy(Competence::getEmployeeId));
        List<Employee> employees = integration.getEmployees(List.copyOf(byEmployee.keySet()));

        return employees.stream()
                .map(employee -> toResult(employee, byEmployee.get(employee.getId()), conditions, skills))
                .sorted(Comparator.comparingInt(EmployeeSearchResult::score).reversed()
                        .thenComparing(EmployeeSearchResult::lastName, FINNISH)
                        .thenComparing(EmployeeSearchResult::firstName, FINNISH))
                .toList();
    }

    private static void requireValid(List<SkillCondition> conditions) {
        if (conditions.isEmpty() || conditions.size() > MAX_CONDITIONS) {
            throw new IllegalArgumentException("A search has one to " + MAX_CONDITIONS + " conditions");
        }
        if (conditions.stream().map(SkillCondition::skillId).distinct().count() < conditions.size()) {
            throw new IllegalArgumentException("A skill is listed twice");
        }
        if (conditions.stream().anyMatch(c -> c.minRating() < 1 || c.minRating() > 5)) {
            throw new IllegalArgumentException("A minimum rating is from 1 to 5");
        }
    }

    /** The conditions' skills in the order asked, then the person's best others, up to ten in all. */
    private static EmployeeSearchResult toResult(
            Employee employee, List<Competence> competences, List<SkillCondition> conditions, Map<UUID, Skill> skills) {
        Map<UUID, Competence> bySkill = competences.stream().collect(Collectors.toMap(Competence::getSkillId, c -> c));
        Set<UUID> conditionSkills = conditions.stream().map(SkillCondition::skillId).collect(Collectors.toSet());

        Stream<Competence> asked = conditions.stream().map(c -> bySkill.get(c.skillId()));
        Stream<Competence> others = competences.stream()
                .filter(c -> !conditionSkills.contains(c.getSkillId()) && skills.containsKey(c.getSkillId()))
                .sorted(Comparator.comparingInt(Competence::getRating).reversed()
                        .thenComparing(c -> skills.get(c.getSkillId()).getName(), FINNISH));
        List<EmployeeSearchResult.RatedSkill> shown = Stream.concat(asked, others)
                .limit(SHOWN_SKILLS)
                .map(c -> new EmployeeSearchResult.RatedSkill(c.getSkillId(), skills.get(c.getSkillId()).getName(), c.getRating()))
                .toList();
        int score = conditions.stream().mapToInt(c -> bySkill.get(c.skillId()).getRating()).sum();

        return new EmployeeSearchResult(
                employee.getId(), employee.getFirstName(), employee.getLastName(), employee.getEmail(), score, shown);
    }

    /**
     * A skill deleted mid-save may have had its SkillDeletedEvent handled before the commit, so the
     * catalog, which deletes before it publishes, is asked again. Best effort: a profile read removes a left-over.
     */
    private Set<UUID> skillsDeletedSince(Set<UUID> savedSkillIds) {
        try {
            Set<UUID> deleted = new HashSet<>(savedSkillIds);
            deleted.removeAll(skillsById(List.copyOf(savedSkillIds)).keySet());
            return deleted;
        } catch (RuntimeException e) {
            log.warn("Could not check that skills {} still exist after saving competences in them", savedSkillIds, e);
            return Set.of();
        }
    }

    private void removeOrphan(Competence competence) {
        log.info("Removing competence {}: its skill {} is deleted", competence.getId(), competence.getSkillId());
        repository.delete(competence);
    }

    /** Best effort: the competence is saved, so a failed publish is logged and the request succeeds. There is no outbox. */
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

    /** One call to the catalog; a skill it does not have is left out of the map. */
    private Map<UUID, Skill> skillsById(List<UUID> skillIds) {
        return integration.findSkillsByIds(Set.copyOf(skillIds)).stream()
                .collect(Collectors.toMap(Skill::getId, s -> s));
    }

    private Employee resolveOrCreateEmployee(AuthenticatedUser user) {
        return integration.getEmployeeByKeycloakId(user.keycloakId())
                .orElseGet(() -> {
                    log.info("Creating new employee for Keycloak user {}", user.keycloakId());
                    return integration.createEmployee();
                });
    }

    private Employee requireEmployee(AuthenticatedUser user) {
        return integration.getEmployeeByKeycloakId(user.keycloakId())
                .orElseThrow(() -> new ResourceNotFoundException("Employee not found"));
    }
}
