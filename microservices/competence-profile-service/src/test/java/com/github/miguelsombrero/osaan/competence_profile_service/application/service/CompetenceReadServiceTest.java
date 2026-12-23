package com.github.miguelsombrero.osaan.competence_profile_service.application.service;

import com.github.miguelsombrero.osaan.competence_profile_service.application.model.RecentRating;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.RatedCompetence;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.CompetenceDetail;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.CompetenceHolder;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.Employee;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.EmployeeCompetences;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.EmployeeSearchResult;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.Skill;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.CompetenceDirectoryPort;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.Competence;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.SkillCondition;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.repository.CompetenceRepository;
import com.github.miguelsombrero.osaan.core.security.AuthenticatedUser;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CompetenceReadServiceTest {

    @Mock
    private CompetenceRepository repository;

    @Mock
    private CompetenceDirectoryPort integration;

    @InjectMocks
    private CompetenceReadService reads;

    private static final UUID EMPLOYEE_ID = UUID.randomUUID();
    private static final UUID SKILL_ID = UUID.randomUUID();
    private static final String KEYCLOAK_ID = "keycloak-123";

    private AuthenticatedUser user;
    private Employee employee;
    private Skill skill;

    @BeforeEach
    void setUp() {
        user = new AuthenticatedUser(KEYCLOAK_ID, "John", "Doe", "john@example.com");
        employee = new Employee(EMPLOYEE_ID, "John", "Doe", "john@example.com", KEYCLOAK_ID);
        skill = new Skill(SKILL_ID, "Python");

        lenient().when(integration.getEmployeeByKeycloakId(KEYCLOAK_ID)).thenReturn(Optional.of(employee));
        lenient().when(integration.findSkillsByIds(Set.of(SKILL_ID))).thenReturn(List.of(skill));
    }

    private static final UUID JAVA_ID = UUID.fromString("bbbbbbbb-0000-0000-0000-00000000000a");
    private static final UUID DOCKER_ID = UUID.fromString("bbbbbbbb-0000-0000-0000-00000000000b");
    private static final SkillCondition JAVA_4 = new SkillCondition(JAVA_ID, 4);
    private static final SkillCondition DOCKER_4 = new SkillCondition(DOCKER_ID, 4);

    @Test
    void getEmployeeCompetences_catalogSkillWasDeleted_keepsOtherProfilesAvailable() {
        UUID secondEmployee = UUID.fromString("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1");
        UUID deletedSkill = UUID.fromString("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2");
        UUID competenceId = UUID.fromString("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3");
        UUID orphanId = UUID.fromString("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4");
        List<UUID> requested = List.of(EMPLOYEE_ID, secondEmployee);
        when(repository.findByEmployeeIdIn(requested)).thenReturn(List.of(
                new Competence(competenceId, EMPLOYEE_ID, SKILL_ID, 4),
                new Competence(orphanId, secondEmployee, deletedSkill, 5)));
        when(integration.findSkillsByIds(Set.of(SKILL_ID, deletedSkill))).thenReturn(List.of(skill));

        assertThat(reads.getEmployeeCompetences(requested)).containsExactly(
                new EmployeeCompetences(EMPLOYEE_ID, List.of(new CompetenceDetail(competenceId, "Python", 4))),
                new EmployeeCompetences(secondEmployee, List.of()));
    }

    @Test
    void getColleagueProfile_skillDeleted_leavesTheCompetenceOutAndRemovesNothing() {
        UUID keptId = UUID.fromString("cccccccc-0000-0000-0000-000000000001");
        when(integration.getEmployees(List.of(EMPLOYEE_ID))).thenReturn(List.of(employee));
        when(repository.findByEmployeeId(EMPLOYEE_ID)).thenReturn(List.of(
                new Competence(keptId, EMPLOYEE_ID, SKILL_ID, 4),
                new Competence(UUID.randomUUID(), EMPLOYEE_ID, JAVA_ID, 2)));
        when(integration.findSkillsByIds(Set.of(SKILL_ID, JAVA_ID))).thenReturn(List.of(skill));

        assertThat(reads.getColleagueProfile(EMPLOYEE_ID).competences())
                .containsExactly(new CompetenceDetail(keptId, "Python", 4));

        // Reading a colleague's profile must not remove the left-over, as the own-profile read does
        verify(repository).findByEmployeeId(EMPLOYEE_ID);
        verifyNoMoreInteractions(repository);
    }

    @Test
    void search_equalScores_orderedBySurnameThenFirstName() {
        Employee best = employeeNamed("Zed", "Zorn");
        Employee abelAmy = employeeNamed("Amy", "Abel");
        Employee abelZoe = employeeNamed("Zoe", "Abel");
        Employee lowest = employeeNamed("Ann", "Aho");
        when(repository.findOfEmployeesMeeting(List.of(JAVA_4, DOCKER_4))).thenReturn(List.of(
                competence(abelZoe, JAVA_ID, 4), competence(abelZoe, DOCKER_ID, 4),
                competence(lowest, JAVA_ID, 4), competence(lowest, DOCKER_ID, 4),
                competence(best, JAVA_ID, 5), competence(best, DOCKER_ID, 5),
                competence(abelAmy, JAVA_ID, 4), competence(abelAmy, DOCKER_ID, 4)));
        when(integration.findSkillsByIds(Set.of(JAVA_ID, DOCKER_ID)))
                .thenReturn(List.of(new Skill(JAVA_ID, "Java"), new Skill(DOCKER_ID, "Docker")));
        when(integration.getEmployees(anyList())).thenReturn(List.of(abelZoe, lowest, best, abelAmy));

        List<EmployeeSearchResult> result = reads.search(List.of(JAVA_4, DOCKER_4));

        assertThat(result).extracting(EmployeeSearchResult::firstName, EmployeeSearchResult::score)
                .containsExactly(tuple("Zed", 10), tuple("Amy", 8), tuple("Zoe", 8), tuple("Ann", 8));
    }

    @Test
    void search_equalScores_surnamesAreOrderedAsInFinnish() {
        List<Employee> people = List.of(employeeNamed("Eero", "Äkkinen"), employeeNamed("Olli", "Zetterberg"),
                employeeNamed("Sami", "von Bonsdorff"), employeeNamed("Vesa", "Virtanen"));
        when(repository.findOfEmployeesMeeting(List.of(JAVA_4))).thenReturn(
                people.stream().map(person -> competence(person, JAVA_ID, 4)).toList());
        when(integration.findSkillsByIds(Set.of(JAVA_ID))).thenReturn(List.of(new Skill(JAVA_ID, "Java")));
        when(integration.getEmployees(anyList())).thenReturn(people);

        List<EmployeeSearchResult> result = reads.search(List.of(JAVA_4));

        assertThat(result).extracting(EmployeeSearchResult::lastName)
                .containsExactly("Virtanen", "von Bonsdorff", "Zetterberg", "Äkkinen");
    }

    @Test
    void search_personWithManySkills_showsTheConditionsFirstThenTheBestUpToTen() {
        Employee person = employeeNamed("Ann", "Aho");
        List<Competence> competences = new ArrayList<>(List.of(
                competence(person, JAVA_ID, 4), competence(person, DOCKER_ID, 5)));
        List<Skill> skills = new ArrayList<>(List.of(new Skill(JAVA_ID, "Java"), new Skill(DOCKER_ID, "Docker")));
        // Ten other skills, three tied on rating 5, so that the cut after eight needs the name order
        String[] others = {"Go", "Rust", "Ada", "Zig", "Lua", "C", "Perl", "Dart", "Elm", "Nim"};
        int[] ratings = {5, 5, 5, 3, 3, 3, 2, 2, 1, 1};
        for (int i = 0; i < others.length; i++) {
            UUID id = UUID.randomUUID();
            competences.add(competence(person, id, ratings[i]));
            skills.add(new Skill(id, others[i]));
        }
        when(repository.findOfEmployeesMeeting(List.of(DOCKER_4, JAVA_4))).thenReturn(competences);
        when(integration.findSkillsByIds(skills.stream().map(Skill::getId).collect(Collectors.toSet()))).thenReturn(skills);
        when(integration.getEmployees(List.of(person.getId()))).thenReturn(List.of(person));

        List<EmployeeSearchResult> result = reads.search(List.of(DOCKER_4, JAVA_4));

        assertThat(result.getFirst().score()).isEqualTo(9);
        assertThat(result.getFirst().skills()).extracting(EmployeeSearchResult.RatedSkill::skillName)
                .containsExactly("Docker", "Java", "Ada", "Go", "Rust", "C", "Lua", "Zig", "Dart", "Perl");
    }

    @Test
    void search_otherSkillsRatedEqually_areOrderedByNameAsInFinnish() {
        Employee person = employeeNamed("Ann", "Aho");
        Skill zen = new Skill(UUID.randomUUID(), "Zen");
        Skill aly = new Skill(UUID.randomUUID(), "Äly");
        when(repository.findOfEmployeesMeeting(List.of(JAVA_4))).thenReturn(List.of(
                competence(person, JAVA_ID, 4), competence(person, aly.getId(), 3), competence(person, zen.getId(), 3)));
        when(integration.findSkillsByIds(Set.of(JAVA_ID, zen.getId(), aly.getId())))
                .thenReturn(List.of(new Skill(JAVA_ID, "Java"), zen, aly));
        when(integration.getEmployees(List.of(person.getId()))).thenReturn(List.of(person));

        List<EmployeeSearchResult> result = reads.search(List.of(JAVA_4));

        assertThat(result.getFirst().skills()).extracting(EmployeeSearchResult.RatedSkill::skillName)
                .containsExactly("Java", "Zen", "Äly");
    }

    @Test
    void search_aConditionSkillTheCatalogNoLongerHas_findsNobody() {
        Employee person = employeeNamed("Ann", "Aho");
        when(repository.findOfEmployeesMeeting(List.of(JAVA_4, DOCKER_4)))
                .thenReturn(List.of(competence(person, JAVA_ID, 4), competence(person, DOCKER_ID, 4)));
        when(integration.findSkillsByIds(Set.of(JAVA_ID, DOCKER_ID))).thenReturn(List.of(new Skill(JAVA_ID, "Java")));

        assertThat(reads.search(List.of(JAVA_4, DOCKER_4))).isEmpty();

        verify(integration, never()).getEmployees(any());
    }

    @Test
    void search_nobodyMeetsTheConditions_doesNotCallTheOtherServices() {
        when(repository.findOfEmployeesMeeting(List.of(JAVA_4))).thenReturn(List.of());

        assertThat(reads.search(List.of(JAVA_4))).isEmpty();

        verifyNoInteractions(integration);
    }

    @Test
    void holders_competencesOfSeveralPeople_listsEachPersonsRatingsOnce() {
        Employee ann = employeeNamed("Ann", "Aho");
        Employee bob = employeeNamed("Bob", "Berg");
        when(repository.findMeetingAny(List.of(JAVA_4, DOCKER_4))).thenReturn(List.of(
                competence(ann, JAVA_ID, 5), competence(bob, DOCKER_ID, 4), competence(ann, DOCKER_ID, 4)));

        List<CompetenceHolder> holders = reads.holders(List.of(JAVA_4, DOCKER_4));

        assertThat(holders).containsExactlyInAnyOrder(
                new CompetenceHolder(ann.getId(), List.of(
                        new CompetenceHolder.Rating(JAVA_ID, 5), new CompetenceHolder.Rating(DOCKER_ID, 4))),
                new CompetenceHolder(bob.getId(), List.of(new CompetenceHolder.Rating(DOCKER_ID, 4))));
    }

    @Test
    void getRecentRatings_othersRatings_areNamedAndTheCallersLeftOut() {
        UUID colleagueId = UUID.randomUUID();
        Instant ratedAt = Instant.parse("2026-12-13T10:00:00Z");
        when(repository.findLatestRated(EMPLOYEE_ID, 7))
                .thenReturn(List.of(new RatedCompetence(colleagueId, SKILL_ID, 4, ratedAt)));
        when(integration.getEmployees(List.of(colleagueId)))
                .thenReturn(List.of(new Employee(colleagueId, "Jane", "Roe", "jane@example.com", "keycloak-456")));

        List<RecentRating> result = reads.getRecentRatings(user);

        assertThat(result).containsExactly(
                new RecentRating(colleagueId, "Jane", "Roe", SKILL_ID, "Python", 4, ratedAt));
    }

    @Test
    void getRecentRatings_deletedSkillOrUnknownEmployee_isLeftOut() {
        UUID known = UUID.randomUUID();
        UUID unknown = UUID.randomUUID();
        UUID deletedSkill = UUID.randomUUID();
        when(repository.findLatestRated(EMPLOYEE_ID, 7)).thenReturn(List.of(
                new RatedCompetence(known, deletedSkill, 4, Instant.EPOCH),
                new RatedCompetence(unknown, SKILL_ID, 4, Instant.EPOCH)));
        when(integration.findSkillsByIds(Set.of(deletedSkill, SKILL_ID))).thenReturn(List.of(skill));
        when(integration.getEmployees(List.of(known, unknown)))
                .thenReturn(List.of(new Employee(known, "Jane", "Roe", "jane@example.com", "keycloak-456")));

        assertThat(reads.getRecentRatings(user)).isEmpty();
    }

    @Test
    void getRecentRatings_nothingRated_asksForNoNames() {
        when(repository.findLatestRated(EMPLOYEE_ID, 7)).thenReturn(List.of());

        assertThat(reads.getRecentRatings(user)).isEmpty();
        verify(integration, never()).getEmployees(any());
    }

    @Test
    void getRecentRatings_callerWithoutAnEmployeeRecord_leavesNobodyOut() {
        when(integration.getEmployeeByKeycloakId(KEYCLOAK_ID)).thenReturn(Optional.empty());

        reads.getRecentRatings(user);

        verify(repository).findLatestRated(null, 7);
    }

    private static Employee employeeNamed(String firstName, String lastName) {
        return new Employee(UUID.randomUUID(), firstName, lastName, firstName + "@example.com", "kc-" + firstName);
    }

    private static Competence competence(Employee employee, UUID skillId, int rating) {
        return new Competence(UUID.randomUUID(), employee.getId(), skillId, rating);
    }
}
