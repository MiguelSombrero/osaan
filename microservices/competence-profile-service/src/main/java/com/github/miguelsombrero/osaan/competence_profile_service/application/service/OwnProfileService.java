package com.github.miguelsombrero.osaan.competence_profile_service.application.service;

import com.github.miguelsombrero.osaan.competence_profile_service.application.model.OwnCompetence;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.CompetenceProfile;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.Employee;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.Skill;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.CompetenceDirectoryPort;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.CompetenceEventPublisher;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.ManageOwnProfilePort;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.Competence;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.repository.CompetenceRepository;
import com.github.miguelsombrero.osaan.core.event.CompetenceRatedEvent;
import com.github.miguelsombrero.osaan.core.exception.ForbiddenException;
import com.github.miguelsombrero.osaan.core.exception.ResourceNotFoundException;
import com.github.miguelsombrero.osaan.core.security.AuthenticatedUser;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import static com.github.miguelsombrero.osaan.competence_profile_service.application.service.NameOrder.FINNISH;

@Slf4j
@Service
@RequiredArgsConstructor
class OwnProfileService implements ManageOwnProfilePort {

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

        List<Competence> stored = repository.findByEmployeeId(employeeId);
        Set<UUID> requestedSkillIds = competences.stream().map(Competence::getSkillId).collect(Collectors.toSet());
        Map<UUID, Skill> skills = skillsById(Stream.concat(requestedSkillIds.stream(), stored.stream().map(Competence::getSkillId))
                .distinct().toList());
        if (!skills.keySet().containsAll(requestedSkillIds)) {
            throw new ResourceNotFoundException("Skill not found");
        }

        RatingSave save = repository.withRatingsLocked(employeeId, current -> {
            Map<UUID, Competence> existing = current.stream().collect(Collectors.toMap(Competence::getSkillId, c -> c));
            List<Competence> toSave = competences.stream()
                    .map(c -> new Competence(
                            Optional.ofNullable(existing.get(c.getSkillId())).map(Competence::getId).orElse(null),
                            employeeId, c.getSkillId(), c.getRating()))
                    .toList();
            return new RatingSave(current, repository.saveAll(toSave));
        });
        List<Competence> committed = save.saved();
        Set<UUID> deleted = refreshSkills(requestedSkillIds, stored, save.before(), skills);
        committed.stream()
                .filter(c -> deleted.contains(c.getSkillId()))
                .forEach(this::removeOrphan);
        List<Competence> savedCompetences = committed.stream()
                .filter(c -> !deleted.contains(c.getSkillId()))
                .toList();

        // Each event lists the skills as they are once its own change and the ones before it are applied
        Map<UUID, CompetenceRatedEvent.RatedSkill> afterChanges = ratedSkills(save.before(), skills);
        deleted.forEach(afterChanges::remove);
        savedCompetences.forEach(c -> {
            Integer previousRating = Optional.ofNullable(afterChanges.get(c.getSkillId()))
                    .map(CompetenceRatedEvent.RatedSkill::rating).orElse(null);
            afterChanges.put(c.getSkillId(), ratedSkill(skills.get(c.getSkillId()), c.getRating()));
            if (!Integer.valueOf(c.getRating()).equals(previousRating)) {
                publishRated(employee, skills.get(c.getSkillId()), previousRating, c.getRating(),
                        inNameOrder(afterChanges));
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
        List<OwnCompetence> competences = stored.stream()
                .filter(c -> skills.containsKey(c.getSkillId()))
                .map(c -> {
                    Skill skill = skills.get(c.getSkillId());
                    return new OwnCompetence(c.getId(), skill.getName(), c.getRating(),
                            skill.approvedUnlessSaidOtherwise());
                })
                .toList();

        return new CompetenceProfile(employee.get(), competences);
    }

    @Override
    public void deleteCompetence(AuthenticatedUser user, UUID competenceId) {
        repository.delete(requireOwnCompetence(requireEmployee(user), competenceId));
    }

    @Override
    public Competence updateCompetenceRating(AuthenticatedUser user, UUID competenceId, int rating) {
        Employee employee = requireEmployee(user);
        Competence competence = requireOwnCompetence(employee, competenceId);
        if (competence.getRating() == rating) {
            return competence;
        }
        // Looked up before saving: an outage then fails the request while nothing has changed. The employee's
        // other skills are named in the same call, for the event
        List<Competence> stored = repository.findByEmployeeId(employee.getId());
        Map<UUID, Skill> skills = skillsById(stored.stream().map(Competence::getSkillId).distinct().toList());
        Skill skill = skills.get(competence.getSkillId());
        if (skill == null) {
            removeOrphan(competence);
            throw new ResourceNotFoundException("Skill not found");
        }
        RatingSave save = repository.withRatingsLocked(employee.getId(), current -> {
            Competence previous = current.stream().filter(c -> c.getId().equals(competenceId)).findFirst()
                    .orElseThrow(() -> new ResourceNotFoundException("Competence not found"));
            Competence updated = new Competence(competenceId, employee.getId(), skill.getId(), rating);
            return new RatingSave(current, List.of(previous.getRating() == rating ? previous : repository.save(updated)));
        });
        Competence saved = save.saved().getFirst();
        refreshSkills(Set.of(), stored, save.before(), skills);
        Map<UUID, CompetenceRatedEvent.RatedSkill> afterChange = ratedSkills(save.before(), skills);
        int previousRating = afterChange.put(skill.getId(), ratedSkill(skill, saved.getRating())).rating();
        if (previousRating != saved.getRating()) {
            publishRated(employee, skill, previousRating, saved.getRating(), inNameOrder(afterChange));
        }
        return saved;
    }

    private record RatingSave(List<Competence> before, List<Competence> saved) {
    }

    @Override
    public void removeCompetencesOfSkill(UUID skillId) {
        log.info("Removing the competences of deleted skill {}", skillId);
        repository.deleteBySkillId(skillId);
    }

    /**
     * A skill deleted mid-save may have had its SkillDeletedEvent handled before the commit, so the
     * catalog, which deletes before it publishes, is asked again. Best effort: a profile read removes a left-over.
     */
    private Set<UUID> refreshSkills(Set<UUID> savedSkillIds, List<Competence> stored,
                                    List<Competence> current, Map<UUID, Skill> skills) {
        // Another save may have added skills since the catalog lookup.
        Set<UUID> lookup = current.stream().map(Competence::getSkillId).collect(Collectors.toSet());
        stored.forEach(c -> lookup.remove(c.getSkillId()));
        lookup.addAll(savedSkillIds);
        if (lookup.isEmpty()) {
            return Set.of();
        }
        try {
            Set<UUID> deleted = new HashSet<>(savedSkillIds);
            Map<UUID, Skill> found = skillsById(List.copyOf(lookup));
            skills.putAll(found);
            deleted.removeAll(found.keySet());
            return deleted;
        } catch (RuntimeException e) {
            log.warn("Could not check that skills {} still exist after saving competences in them", lookup, e);
            return Set.of();
        }
    }

    private void removeOrphan(Competence competence) {
        log.info("Removing competence {}: its skill {} is deleted", competence.getId(), competence.getSkillId());
        repository.delete(competence);
    }

    /** Best effort: the competence is saved, so a failed publish is logged and the request succeeds. There is no outbox. */
    private void publishRated(Employee employee, Skill skill, Integer previousRating, int rating,
                              List<CompetenceRatedEvent.RatedSkill> skillsAfter) {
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
                rating,
                skillsAfter);
        try {
            producer.publishCompetenceRated(event);
        } catch (RuntimeException e) {
            log.error("Lost CompetenceRatedEvent: the competence in skill {} of employee {} was saved with rating {}"
                            + " (previously {}), but subscribers were not notified: {}",
                    skill.getId(), employee.getId(), rating, previousRating, event, e);
        }
    }

    /** The competences in skills the catalog has, by skill; one it no longer has was deleted and is left out. */
    private static Map<UUID, CompetenceRatedEvent.RatedSkill> ratedSkills(List<Competence> competences, Map<UUID, Skill> skills) {
        Map<UUID, CompetenceRatedEvent.RatedSkill> rated = new LinkedHashMap<>();
        competences.stream()
                .filter(c -> skills.containsKey(c.getSkillId()))
                .forEach(c -> rated.put(c.getSkillId(), ratedSkill(skills.get(c.getSkillId()), c.getRating())));
        return rated;
    }

    // By name, so that an event does not depend on the order the database happens to answer in
    private static List<CompetenceRatedEvent.RatedSkill> inNameOrder(Map<UUID, CompetenceRatedEvent.RatedSkill> rated) {
        return rated.values().stream()
                .sorted(Comparator.comparing(CompetenceRatedEvent.RatedSkill::skillName, FINNISH))
                .toList();
    }

    private static CompetenceRatedEvent.RatedSkill ratedSkill(Skill skill, int rating) {
        return new CompetenceRatedEvent.RatedSkill(skill.getId(), skill.getName(), rating);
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

    private Competence requireOwnCompetence(Employee employee, UUID competenceId) {
        Competence competence = repository.findById(competenceId)
                .orElseThrow(() -> new ResourceNotFoundException("Competence not found"));
        if (!competence.getEmployeeId().equals(employee.getId())) {
            throw new ForbiddenException("Competence " + competenceId + " belongs to another employee");
        }
        return competence;
    }
}
