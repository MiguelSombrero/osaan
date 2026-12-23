package com.github.miguelsombrero.osaan.competence_profile_service.application.service;

import com.github.miguelsombrero.osaan.competence_profile_service.application.model.ColleagueProfile;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.CompetenceDetail;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.CompetenceHolder;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.Employee;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.EmployeeCompetences;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.EmployeeSearchResult;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.RecentRating;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.Skill;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.CompetenceDirectoryPort;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.ReadCompetencesPort;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.Competence;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.RatedCompetence;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.RatingHistory;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.SearchConditions;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.SkillCondition;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.repository.CompetenceRepository;
import com.github.miguelsombrero.osaan.core.exception.ForbiddenException;
import com.github.miguelsombrero.osaan.core.exception.ResourceNotFoundException;
import com.github.miguelsombrero.osaan.core.security.AuthenticatedUser;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import static com.github.miguelsombrero.osaan.competence_profile_service.application.service.NameOrder.FINNISH;

@Service
@RequiredArgsConstructor
class CompetenceReadService implements ReadCompetencesPort {

    private static final int RECENT_RATINGS = 7;
    private static final int SHOWN_SKILLS = 10;

    private final CompetenceRepository repository;
    private final CompetenceDirectoryPort integration;

    @Override
    public List<EmployeeCompetences> getEmployeeCompetences(List<UUID> employeeIds) {
        List<Competence> stored = repository.findByEmployeeIdIn(employeeIds);
        Map<UUID, Skill> skills = skillsById(stored.stream().map(Competence::getSkillId).distinct().toList());
        Map<UUID, List<CompetenceDetail>> byEmployee = stored.stream()
                .filter(c -> skills.containsKey(c.getSkillId()))
                .collect(Collectors.groupingBy(Competence::getEmployeeId, Collectors.mapping(
                        c -> new CompetenceDetail(c.getId(), skills.get(c.getSkillId()).getName(), c.getRating()),
                        Collectors.toList())));
        return employeeIds.stream().distinct()
                .map(id -> new EmployeeCompetences(id, byEmployee.getOrDefault(id, List.of())))
                .toList();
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
    public List<EmployeeSearchResult> search(List<SkillCondition> requested) {
        List<SkillCondition> conditions = new SearchConditions(requested).conditions();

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

    @Override
    public List<CompetenceHolder> holders(List<SkillCondition> requested) {
        List<SkillCondition> conditions = new SearchConditions(requested).conditions();

        return repository.findMeetingAny(conditions).stream()
                .collect(Collectors.groupingBy(Competence::getEmployeeId, Collectors.mapping(
                        c -> new CompetenceHolder.Rating(c.getSkillId(), c.getRating()), Collectors.toList())))
                .entrySet().stream()
                .map(entry -> new CompetenceHolder(entry.getKey(), entry.getValue()))
                .toList();
    }

    @Override
    public ColleagueProfile getColleagueProfile(UUID employeeId) {
        Employee employee = integration.getEmployees(List.of(employeeId)).stream().findFirst()
                .orElseThrow(() -> new ResourceNotFoundException("Employee not found"));
        List<Competence> stored = repository.findByEmployeeId(employeeId);
        Map<UUID, Skill> skills = skillsById(stored.stream().map(Competence::getSkillId).toList());
        List<CompetenceDetail> competences = stored.stream()
                .filter(c -> skills.containsKey(c.getSkillId()))
                .map(c -> new CompetenceDetail(c.getId(), skills.get(c.getSkillId()).getName(), c.getRating()))
                .toList();
        return new ColleagueProfile(employee.getFirstName(), employee.getLastName(), employee.getEmail(), competences);
    }

    @Override
    public List<RatingHistory> getRatingHistory(AuthenticatedUser user, boolean manager, UUID employeeId) {
        if (!manager && integration.getEmployeeByKeycloakId(user.keycloakId())
                .map(Employee::getId)
                .filter(employeeId::equals)
                .isEmpty()) {
            throw new ForbiddenException("Rating history of employee " + employeeId + " is not the user's to read");
        }
        return RatingHistory.of(repository.findRatingChanges(employeeId));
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

    /** One call to the catalog; a skill it does not have is left out of the map. */
    private Map<UUID, Skill> skillsById(List<UUID> skillIds) {
        return integration.findSkillsByIds(Set.copyOf(skillIds)).stream()
                .collect(Collectors.toMap(Skill::getId, s -> s));
    }
}
