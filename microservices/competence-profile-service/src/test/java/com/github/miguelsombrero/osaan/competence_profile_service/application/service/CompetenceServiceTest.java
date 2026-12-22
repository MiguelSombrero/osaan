package com.github.miguelsombrero.osaan.competence_profile_service.application.service;

import com.github.miguelsombrero.osaan.competence_profile_service.application.model.RecentRating;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.RatedCompetence;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.CompetenceDetail;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.CompetenceHolder;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.CompetenceProfile;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.Employee;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.EmployeeCompetences;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.EmployeeSearchResult;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.Skill;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.CompetenceDirectoryPort;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.CompetenceEventPublisher;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.Competence;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.SkillCondition;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.repository.CompetenceRepository;
import com.github.miguelsombrero.osaan.core.event.CompetenceRatedEvent;
import com.github.miguelsombrero.osaan.core.exception.ForbiddenException;
import com.github.miguelsombrero.osaan.core.exception.ResourceNotFoundException;
import com.github.miguelsombrero.osaan.core.exception.ServiceUnavailableException;
import com.github.miguelsombrero.osaan.core.security.AuthenticatedUser;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.tuple;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.*;

@ExtendWith({MockitoExtension.class, OutputCaptureExtension.class})
class CompetenceServiceTest {

    @Mock
    private CompetenceRepository repository;

    @Mock
    private CompetenceDirectoryPort integration;

    @Mock
    private CompetenceEventPublisher producer;

    @InjectMocks
    private CompetenceService service;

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

    @Test
    void saveCompetences_newSkill_insertsACompetence() {
        Competence incoming = new Competence(null, null, SKILL_ID, 3);
        Competence savedEntity = new Competence(UUID.randomUUID(), EMPLOYEE_ID, SKILL_ID, 3);

        when(repository.findByEmployeeId(EMPLOYEE_ID)).thenReturn(List.of());
        when(repository.saveAll(anyList())).thenReturn(List.of(savedEntity));

        service.saveCompetences(user, List.of(incoming));

        ArgumentCaptor<List<Competence>> captor = ArgumentCaptor.captor();
        verify(repository).saveAll(captor.capture());

        List<Competence> saved = captor.getValue();
        assertThat(saved).hasSize(1);
        assertThat(saved.get(0).getId()).isNull();
        assertThat(saved.get(0).getSkillId()).isEqualTo(SKILL_ID);
        assertThat(saved.get(0).getRating()).isEqualTo(3);
    }

    @Test
    void saveCompetences_existingSkill_updatesTheCompetence() {
        UUID existingId = UUID.randomUUID();
        Competence incoming = new Competence(null, null, SKILL_ID, 4);
        Competence existingEntity = new Competence(existingId, EMPLOYEE_ID, SKILL_ID, 3);
        Competence savedEntity = new Competence(existingId, EMPLOYEE_ID, SKILL_ID, 4);

        when(repository.findByEmployeeId(EMPLOYEE_ID)).thenReturn(List.of(existingEntity));
        when(repository.saveAll(anyList())).thenReturn(List.of(savedEntity));

        service.saveCompetences(user, List.of(incoming));

        ArgumentCaptor<List<Competence>> captor = ArgumentCaptor.captor();
        verify(repository).saveAll(captor.capture());

        List<Competence> saved = captor.getValue();
        assertThat(saved).hasSize(1);
        assertThat(saved.get(0).getId()).isEqualTo(existingId);
        assertThat(saved.get(0).getRating()).isEqualTo(4);
    }

    @Test
    void saveCompetences_newCompetence_publishesAnEventWithoutAPreviousRating() {
        Competence savedEntity = new Competence(UUID.randomUUID(), EMPLOYEE_ID, SKILL_ID, 3);
        when(repository.findByEmployeeId(EMPLOYEE_ID)).thenReturn(List.of());
        when(repository.saveAll(anyList())).thenReturn(List.of(savedEntity));
        Instant before = Instant.now();

        service.saveCompetences(user, List.of(new Competence(null, null, SKILL_ID, 3)));

        CompetenceRatedEvent published = publishedEvent();
        assertThat(published.eventId()).isNotNull();
        assertThat(published.ratedAt()).isBetween(before, Instant.now());
        assertThat(published.employeeId()).isEqualTo(EMPLOYEE_ID);
        assertThat(published.firstName()).isEqualTo("John");
        assertThat(published.lastName()).isEqualTo("Doe");
        assertThat(published.email()).isEqualTo("john@example.com");
        assertThat(published.skillId()).isEqualTo(SKILL_ID);
        assertThat(published.skillName()).isEqualTo("Python");
        assertThat(published.previousRating()).isNull();
        assertThat(published.rating()).isEqualTo(3);
    }

    @Test
    void saveCompetences_changedRating_publishesThePreviousAndTheNewRating() {
        UUID existingId = UUID.randomUUID();
        when(repository.findByEmployeeId(EMPLOYEE_ID))
                .thenReturn(List.of(new Competence(existingId, EMPLOYEE_ID, SKILL_ID, 2)));
        when(repository.saveAll(anyList()))
                .thenReturn(List.of(new Competence(existingId, EMPLOYEE_ID, SKILL_ID, 5)));

        service.saveCompetences(user, List.of(new Competence(null, null, SKILL_ID, 5)));

        assertThat(publishedEvent().previousRating()).isEqualTo(2);
        assertThat(publishedEvent().rating()).isEqualTo(5);
    }

    @Test
    void saveCompetences_event_listsTheEmployeesSkillsOnceTheChangeIsApplied() {
        UUID javaId = UUID.randomUUID();
        UUID gone = UUID.randomUUID();
        UUID existingId = UUID.randomUUID();
        when(integration.findSkillsByIds(Set.of(SKILL_ID, javaId, gone)))
                .thenReturn(List.of(skill, new Skill(javaId, "Java")));
        when(repository.findByEmployeeId(EMPLOYEE_ID)).thenReturn(List.of(
                new Competence(existingId, EMPLOYEE_ID, SKILL_ID, 2),
                new Competence(UUID.randomUUID(), EMPLOYEE_ID, javaId, 4),
                new Competence(UUID.randomUUID(), EMPLOYEE_ID, gone, 5)));
        when(repository.saveAll(anyList())).thenReturn(List.of(new Competence(existingId, EMPLOYEE_ID, SKILL_ID, 5)));

        service.saveCompetences(user, List.of(new Competence(null, null, SKILL_ID, 5)));

        // The skill the catalog no longer has is not the employee's any more
        assertThat(publishedEvent().skills()).containsExactly(
                new CompetenceRatedEvent.RatedSkill(javaId, "Java", 4),
                new CompetenceRatedEvent.RatedSkill(SKILL_ID, "Python", 5));
    }

    @Test
    void saveCompetences_severalSkillsInOneRequest_eachEventListsTheChangesUpToItAndNotAfter() {
        UUID javaId = UUID.randomUUID();
        UUID dockerId = UUID.randomUUID();
        when(integration.findSkillsByIds(Set.of(javaId, dockerId)))
                .thenReturn(List.of(new Skill(javaId, "Java"), new Skill(dockerId, "Docker")));
        when(repository.findByEmployeeId(EMPLOYEE_ID)).thenReturn(List.of());
        when(repository.saveAll(anyList())).thenReturn(List.of(
                new Competence(UUID.randomUUID(), EMPLOYEE_ID, javaId, 4),
                new Competence(UUID.randomUUID(), EMPLOYEE_ID, dockerId, 3)));

        service.saveCompetences(user, List.of(
                new Competence(null, null, javaId, 4), new Competence(null, null, dockerId, 3)));

        ArgumentCaptor<CompetenceRatedEvent> events = ArgumentCaptor.captor();
        verify(producer, times(2)).publishCompetenceRated(events.capture());
        assertThat(events.getAllValues().get(0).skills())
                .containsExactly(new CompetenceRatedEvent.RatedSkill(javaId, "Java", 4));
        assertThat(events.getAllValues().get(1).skills()).containsExactly(
                new CompetenceRatedEvent.RatedSkill(dockerId, "Docker", 3),
                new CompetenceRatedEvent.RatedSkill(javaId, "Java", 4));
    }

    @Test
    void updateCompetenceRating_event_listsTheEmployeesSkillsOnceTheChangeIsApplied() {
        UUID javaId = UUID.randomUUID();
        Competence own = new Competence(UUID.randomUUID(), EMPLOYEE_ID, SKILL_ID, 2);
        when(integration.findSkillsByIds(Set.of(SKILL_ID, javaId))).thenReturn(List.of(skill, new Skill(javaId, "Java")));
        when(repository.findById(own.getId())).thenReturn(Optional.of(own));
        when(repository.findByEmployeeId(EMPLOYEE_ID))
                .thenReturn(List.of(own, new Competence(UUID.randomUUID(), EMPLOYEE_ID, javaId, 4)));
        when(repository.save(own)).thenReturn(own);

        service.updateCompetenceRating(user, own.getId(), 5);

        assertThat(publishedEvent().skills()).containsExactly(
                new CompetenceRatedEvent.RatedSkill(javaId, "Java", 4),
                new CompetenceRatedEvent.RatedSkill(SKILL_ID, "Python", 5));
    }

    @Test
    void saveCompetences_unchangedRating_publishesNothing() {
        UUID existingId = UUID.randomUUID();
        when(repository.findByEmployeeId(EMPLOYEE_ID))
                .thenReturn(List.of(new Competence(existingId, EMPLOYEE_ID, SKILL_ID, 2)));
        when(repository.saveAll(anyList()))
                .thenReturn(List.of(new Competence(existingId, EMPLOYEE_ID, SKILL_ID, 2)));

        service.saveCompetences(user, List.of(new Competence(null, null, SKILL_ID, 2)));

        verifyNoInteractions(producer);
    }

    @Test
    void saveCompetences_publishFails_answersTheSavedCompetencesAndLogsTheLostEvent(CapturedOutput output) {
        Competence savedEntity = new Competence(UUID.randomUUID(), EMPLOYEE_ID, SKILL_ID, 3);
        when(repository.findByEmployeeId(EMPLOYEE_ID)).thenReturn(List.of());
        when(repository.saveAll(anyList())).thenReturn(List.of(savedEntity));
        doThrow(new IllegalStateException("broker down")).when(producer).publishCompetenceRated(any());

        List<Competence> result = service.saveCompetences(user, List.of(new Competence(null, null, SKILL_ID, 3)));

        assertThat(result).containsExactly(savedEntity);
        assertThat(output.getAll()).contains("ERROR").contains("Lost CompetenceRatedEvent").contains(SKILL_ID.toString());
    }

    @Test
    void saveCompetences_catalogDownAfterTheSave_answersAndPublishesWhatWasSaved() {
        Competence savedEntity = new Competence(UUID.randomUUID(), EMPLOYEE_ID, SKILL_ID, 3);
        when(integration.findSkillsByIds(Set.of(SKILL_ID)))
                .thenReturn(List.of(skill))
                .thenThrow(new ServiceUnavailableException("skill-catalog-service is down"));
        when(repository.findByEmployeeId(EMPLOYEE_ID)).thenReturn(List.of());
        when(repository.saveAll(anyList())).thenReturn(List.of(savedEntity));

        List<Competence> result = service.saveCompetences(user, List.of(new Competence(null, null, SKILL_ID, 3)));

        assertThat(result).containsExactly(savedEntity);
        verify(repository, never()).delete(any());
        assertThat(publishedEvent().skillId()).isEqualTo(SKILL_ID);
    }

    @Test
    void saveCompetences_userHasNoEmployee_createsOne() {
        when(integration.getEmployeeByKeycloakId(KEYCLOAK_ID)).thenReturn(Optional.empty());
        when(integration.createEmployee()).thenReturn(employee);
        when(repository.findByEmployeeId(EMPLOYEE_ID)).thenReturn(List.of());
        when(repository.saveAll(anyList()))
                .thenReturn(List.of(new Competence(UUID.randomUUID(), EMPLOYEE_ID, SKILL_ID, 3)));

        service.saveCompetences(user, List.of(new Competence(null, null, SKILL_ID, 3)));

        verify(integration).createEmployee();
        verify(repository).saveAll(List.of(new Competence(null, EMPLOYEE_ID, SKILL_ID, 3)));
    }

    @Test
    void getProfile_returnsCompetencesWithSkillNames() {
        UUID competenceId = UUID.randomUUID();
        when(repository.findByEmployeeId(EMPLOYEE_ID))
                .thenReturn(List.of(new Competence(competenceId, EMPLOYEE_ID, SKILL_ID, 4)));

        CompetenceProfile profile = service.getProfile(user);

        assertThat(profile.employee()).isEqualTo(employee);
        assertThat(profile.competences()).containsExactly(new CompetenceDetail(competenceId, "Python", 4));
    }

    @Test
    void getProfile_leavesOutACompetenceWhoseSkillIsGone() {
        UUID competenceId = UUID.randomUUID();
        UUID deletedSkillId = UUID.randomUUID();
        when(integration.findSkillsByIds(Set.of(deletedSkillId, SKILL_ID))).thenReturn(List.of(skill));
        when(repository.findByEmployeeId(EMPLOYEE_ID)).thenReturn(List.of(
                new Competence(UUID.randomUUID(), EMPLOYEE_ID, deletedSkillId, 2),
                new Competence(competenceId, EMPLOYEE_ID, SKILL_ID, 4)));

        CompetenceProfile profile = service.getProfile(user);

        assertThat(profile.competences()).containsExactly(new CompetenceDetail(competenceId, "Python", 4));
    }

    @Test
    void saveCompetences_unknownSkill_savesNothing() {
        UUID missingSkillId = UUID.randomUUID();
        when(integration.findSkillsByIds(Set.of(SKILL_ID, missingSkillId))).thenReturn(List.of(skill));

        assertThatThrownBy(() -> service.saveCompetences(user,
                List.of(new Competence(null, null, SKILL_ID, 3), new Competence(null, null, missingSkillId, 3))))
                .isInstanceOf(ResourceNotFoundException.class);

        verify(repository, never()).saveAll(anyList());
        verifyNoInteractions(producer);
    }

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

        assertThat(service.getEmployeeCompetences(requested)).containsExactly(
                new EmployeeCompetences(EMPLOYEE_ID, List.of(new CompetenceDetail(competenceId, "Python", 4))),
                new EmployeeCompetences(secondEmployee, List.of()));
    }

    @Test
    void getProfile_userHasNoEmployee_returnsEmptyProfile() {
        when(integration.getEmployeeByKeycloakId(KEYCLOAK_ID)).thenReturn(Optional.empty());

        CompetenceProfile profile = service.getProfile(user);

        assertThat(profile.employee()).isNull();
        assertThat(profile.competences()).isEmpty();
        verifyNoInteractions(repository);
    }

    @Test
    void deleteCompetence_deletesOwnCompetence() {
        Competence own = new Competence(UUID.randomUUID(), EMPLOYEE_ID, SKILL_ID, 3);
        when(repository.findById(own.getId())).thenReturn(Optional.of(own));

        service.deleteCompetence(user, own.getId());

        verify(repository).delete(own);
    }

    @Test
    void deleteCompetence_refusesAnotherEmployeesCompetence() {
        Competence other = new Competence(UUID.randomUUID(), UUID.randomUUID(), SKILL_ID, 3);
        when(repository.findById(other.getId())).thenReturn(Optional.of(other));

        assertThrows(() -> service.deleteCompetence(user, other.getId()), ForbiddenException.class);

        verify(repository, never()).delete(any());
    }

    @Test
    void deleteCompetence_reportsMissingCompetence() {
        UUID missing = UUID.randomUUID();
        when(repository.findById(missing)).thenReturn(Optional.empty());

        assertThrows(() -> service.deleteCompetence(user, missing), ResourceNotFoundException.class);
    }

    @Test
    void deleteCompetence_userHasNoEmployee_reportsNotFound() {
        when(integration.getEmployeeByKeycloakId(KEYCLOAK_ID)).thenReturn(Optional.empty());

        assertThrows(() -> service.deleteCompetence(user, UUID.randomUUID()), ResourceNotFoundException.class);

        verifyNoInteractions(repository);
    }

    @Test
    void updateCompetenceRating_savesNewRatingOnOwnCompetence() {
        Competence own = new Competence(UUID.randomUUID(), EMPLOYEE_ID, SKILL_ID, 3);
        when(repository.findById(own.getId())).thenReturn(Optional.of(own));
        when(repository.findByEmployeeId(EMPLOYEE_ID)).thenReturn(List.of(own));
        when(repository.save(own)).thenReturn(own);

        Competence updated = service.updateCompetenceRating(user, own.getId(), 5);

        assertThat(updated.getRating()).isEqualTo(5);
        verify(repository).save(own);
    }

    @Test
    void updateCompetenceRating_changedRating_publishesThePreviousAndTheNewRating() {
        Competence own = new Competence(UUID.randomUUID(), EMPLOYEE_ID, SKILL_ID, 2);
        when(repository.findById(own.getId())).thenReturn(Optional.of(own));
        when(repository.findByEmployeeId(EMPLOYEE_ID)).thenReturn(List.of(own));
        when(repository.save(own)).thenReturn(own);

        service.updateCompetenceRating(user, own.getId(), 5);

        CompetenceRatedEvent published = publishedEvent();
        assertThat(published.employeeId()).isEqualTo(EMPLOYEE_ID);
        assertThat(published.skillId()).isEqualTo(SKILL_ID);
        assertThat(published.skillName()).isEqualTo("Python");
        assertThat(published.previousRating()).isEqualTo(2);
        assertThat(published.rating()).isEqualTo(5);
    }

    @Test
    void updateCompetenceRating_sameRating_savesAndPublishesNothing() {
        Competence own = new Competence(UUID.randomUUID(), EMPLOYEE_ID, SKILL_ID, 3);
        when(repository.findById(own.getId())).thenReturn(Optional.of(own));

        Competence unchanged = service.updateCompetenceRating(user, own.getId(), 3);

        assertThat(unchanged.getRating()).isEqualTo(3);
        verify(repository, never()).save(any());
        verifyNoInteractions(producer);
    }

    @Test
    void updateCompetenceRating_skillGone_removesTheCompetenceAndReportsNotFound() {
        UUID deletedSkillId = UUID.randomUUID();
        Competence own = new Competence(UUID.randomUUID(), EMPLOYEE_ID, deletedSkillId, 2);
        when(integration.findSkillsByIds(Set.of(deletedSkillId))).thenReturn(List.of());
        when(repository.findById(own.getId())).thenReturn(Optional.of(own));
        when(repository.findByEmployeeId(EMPLOYEE_ID)).thenReturn(List.of(own));

        assertThatThrownBy(() -> service.updateCompetenceRating(user, own.getId(), 5))
                .isInstanceOf(ResourceNotFoundException.class);

        verify(repository).delete(own);
        verify(repository, never()).save(any());
        verifyNoInteractions(producer);
    }

    @Test
    void updateCompetenceRating_refusesAnotherEmployeesCompetence() {
        Competence other = new Competence(UUID.randomUUID(), UUID.randomUUID(), SKILL_ID, 3);
        when(repository.findById(other.getId())).thenReturn(Optional.of(other));

        assertThrows(() -> service.updateCompetenceRating(user, other.getId(), 5), ForbiddenException.class);

        verify(repository, never()).save(any());
    }

    @Test
    void updateCompetenceRating_reportsMissingCompetence() {
        UUID missing = UUID.randomUUID();
        when(repository.findById(missing)).thenReturn(Optional.empty());

        assertThrows(() -> service.updateCompetenceRating(user, missing, 5), ResourceNotFoundException.class);
    }

    private static final UUID JAVA_ID = UUID.fromString("bbbbbbbb-0000-0000-0000-00000000000a");
    private static final UUID DOCKER_ID = UUID.fromString("bbbbbbbb-0000-0000-0000-00000000000b");
    private static final SkillCondition JAVA_4 = new SkillCondition(JAVA_ID, 4);
    private static final SkillCondition DOCKER_4 = new SkillCondition(DOCKER_ID, 4);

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

        List<EmployeeSearchResult> result = service.search(List.of(JAVA_4, DOCKER_4));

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

        List<EmployeeSearchResult> result = service.search(List.of(JAVA_4));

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

        List<EmployeeSearchResult> result = service.search(List.of(DOCKER_4, JAVA_4));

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

        List<EmployeeSearchResult> result = service.search(List.of(JAVA_4));

        assertThat(result.getFirst().skills()).extracting(EmployeeSearchResult.RatedSkill::skillName)
                .containsExactly("Java", "Zen", "Äly");
    }

    @Test
    void search_aConditionSkillTheCatalogNoLongerHas_findsNobody() {
        Employee person = employeeNamed("Ann", "Aho");
        when(repository.findOfEmployeesMeeting(List.of(JAVA_4, DOCKER_4)))
                .thenReturn(List.of(competence(person, JAVA_ID, 4), competence(person, DOCKER_ID, 4)));
        when(integration.findSkillsByIds(Set.of(JAVA_ID, DOCKER_ID))).thenReturn(List.of(new Skill(JAVA_ID, "Java")));

        assertThat(service.search(List.of(JAVA_4, DOCKER_4))).isEmpty();

        verify(integration, never()).getEmployees(any());
    }

    @Test
    void search_nobodyMeetsTheConditions_doesNotCallTheOtherServices() {
        when(repository.findOfEmployeesMeeting(List.of(JAVA_4))).thenReturn(List.of());

        assertThat(service.search(List.of(JAVA_4))).isEmpty();

        verifyNoInteractions(integration);
    }

    @Test
    void search_sixConditions_isRejected() {
        List<SkillCondition> six = Stream.generate(UUID::randomUUID).limit(6)
                .map(id -> new SkillCondition(id, 3)).toList();

        assertThatThrownBy(() -> service.search(six)).isInstanceOf(IllegalArgumentException.class);

        verifyNoInteractions(repository, integration);
    }

    @Test
    void search_aSkillListedTwice_isRejected() {
        assertThatThrownBy(() -> service.search(List.of(JAVA_4, new SkillCondition(JAVA_ID, 2))))
                .isInstanceOf(IllegalArgumentException.class);

        verifyNoInteractions(repository, integration);
    }

    // The edges of what is allowed: five conditions, and the lowest and highest minimum ratings
    @Test
    void search_fiveConditionsAtTheEdgeRatings_areAccepted() {
        List<SkillCondition> five = List.of(
                new SkillCondition(UUID.randomUUID(), 1), new SkillCondition(UUID.randomUUID(), 5),
                new SkillCondition(UUID.randomUUID(), 3), new SkillCondition(UUID.randomUUID(), 2),
                new SkillCondition(UUID.randomUUID(), 4));
        when(repository.findOfEmployeesMeeting(five)).thenReturn(List.of());

        assertThat(service.search(five)).isEmpty();
    }

    @ParameterizedTest
    @ValueSource(ints = {0, 6})
    void search_ratingOutsideOneToFive_isRejected(int rating) {
        assertThatThrownBy(() -> service.search(List.of(new SkillCondition(JAVA_ID, rating))))
                .isInstanceOf(IllegalArgumentException.class);

        verifyNoInteractions(repository, integration);
    }

    @Test
    void holders_competencesOfSeveralPeople_listsEachPersonsRatingsOnce() {
        Employee ann = employeeNamed("Ann", "Aho");
        Employee bob = employeeNamed("Bob", "Berg");
        when(repository.findMeetingAny(List.of(JAVA_4, DOCKER_4))).thenReturn(List.of(
                competence(ann, JAVA_ID, 5), competence(bob, DOCKER_ID, 4), competence(ann, DOCKER_ID, 4)));

        List<CompetenceHolder> holders = service.holders(List.of(JAVA_4, DOCKER_4));

        assertThat(holders).containsExactlyInAnyOrder(
                new CompetenceHolder(ann.getId(), List.of(
                        new CompetenceHolder.Rating(JAVA_ID, 5), new CompetenceHolder.Rating(DOCKER_ID, 4))),
                new CompetenceHolder(bob.getId(), List.of(new CompetenceHolder.Rating(DOCKER_ID, 4))));
    }

    @Test
    void holders_skillListedTwice_isRejected() {
        assertThatThrownBy(() -> service.holders(List.of(new SkillCondition(JAVA_ID, 3), new SkillCondition(JAVA_ID, 4))))
                .isInstanceOf(IllegalArgumentException.class);

        verifyNoInteractions(repository);
    }

    private static Employee employeeNamed(String firstName, String lastName) {
        return new Employee(UUID.randomUUID(), firstName, lastName, firstName + "@example.com", "kc-" + firstName);
    }

    private static Competence competence(Employee employee, UUID skillId, int rating) {
        return new Competence(UUID.randomUUID(), employee.getId(), skillId, rating);
    }

    @Test
    void saveCompetences_manyCompetences_looksUpTheEmployeesCompetencesOnce() {
        List<Competence> incoming = Stream.generate(UUID::randomUUID).limit(10)
                .map(skillId -> new Competence(null, null, skillId, 3)).toList();
        when(integration.findSkillsByIds(incoming.stream().map(Competence::getSkillId).collect(Collectors.toSet())))
                .thenReturn(incoming.stream().map(c -> new Skill(c.getSkillId(), "skill")).toList());
        when(repository.findByEmployeeId(EMPLOYEE_ID)).thenReturn(List.of());
        when(repository.saveAll(anyList())).thenReturn(List.of());

        service.saveCompetences(user, incoming);

        verify(repository, times(1)).findByEmployeeId(EMPLOYEE_ID);
        verify(repository, never()).findByEmployeeIdAndSkillId(any(), any());
        // Once before the save and once after it, not once per skill
        verify(integration, times(2)).findSkillsByIds(any());
    }

    @Test
    void getRecentRatings_othersRatings_areNamedAndTheCallersLeftOut() {
        UUID colleagueId = UUID.randomUUID();
        Instant ratedAt = Instant.parse("2026-12-13T10:00:00Z");
        when(repository.findLatestRated(EMPLOYEE_ID, 7))
                .thenReturn(List.of(new RatedCompetence(colleagueId, SKILL_ID, 4, ratedAt)));
        when(integration.getEmployees(List.of(colleagueId)))
                .thenReturn(List.of(new Employee(colleagueId, "Jane", "Roe", "jane@example.com", "keycloak-456")));

        List<RecentRating> result = service.getRecentRatings(user);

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

        assertThat(service.getRecentRatings(user)).isEmpty();
    }

    @Test
    void getRecentRatings_nothingRated_asksForNoNames() {
        when(repository.findLatestRated(EMPLOYEE_ID, 7)).thenReturn(List.of());

        assertThat(service.getRecentRatings(user)).isEmpty();
        verify(integration, never()).getEmployees(any());
    }

    @Test
    void getRecentRatings_callerWithoutAnEmployeeRecord_leavesNobodyOut() {
        when(integration.getEmployeeByKeycloakId(KEYCLOAK_ID)).thenReturn(Optional.empty());

        service.getRecentRatings(user);

        verify(repository).findLatestRated(null, 7);
    }

    private CompetenceRatedEvent publishedEvent() {
        ArgumentCaptor<CompetenceRatedEvent> captor = ArgumentCaptor.captor();
        verify(producer).publishCompetenceRated(captor.capture());
        return captor.getValue();
    }

    private static void assertThrows(ThrowingCallable call, Class<? extends RuntimeException> type) {
        assertThatThrownBy(call).isInstanceOf(type);
    }
}
