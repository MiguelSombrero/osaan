package com.github.miguelsombrero.osaan.competence_profile_service.application.service;

import com.github.miguelsombrero.osaan.core.exception.UnknownSkillException;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.OwnCompetence;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.CompetenceProfile;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.Employee;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.Skill;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.CompetenceDirectoryPort;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.CompetenceEventPublisher;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.Competence;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.repository.CompetenceRepository;
import com.github.miguelsombrero.osaan.core.event.CompetenceRatedEvent;
import com.github.miguelsombrero.osaan.core.exception.ResourceNotFoundException;
import com.github.miguelsombrero.osaan.core.exception.ServiceUnavailableException;
import com.github.miguelsombrero.osaan.core.security.AuthenticatedUser;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith({MockitoExtension.class, OutputCaptureExtension.class})
class OwnProfileServiceTest {

    @Mock
    private CompetenceRepository repository;

    @Mock
    private CompetenceDirectoryPort integration;

    @Mock
    private CompetenceEventPublisher producer;

    @InjectMocks
    private OwnProfileService ownProfile;

    private static final UUID EMPLOYEE_ID = UUID.randomUUID();
    private static final UUID SKILL_ID = UUID.randomUUID();
    private static final String KEYCLOAK_ID = "keycloak-123";

    private AuthenticatedUser user;
    private Employee employee;
    private Skill skill;

    @BeforeEach
    void setUp() {
        lenient().when(repository.withRatingsLocked(eq(EMPLOYEE_ID), any())).thenAnswer(call -> {
            Function<List<Competence>, Object> write = call.getArgument(1);
            return write.apply(repository.findByEmployeeId(EMPLOYEE_ID));
        });
        user = new AuthenticatedUser(KEYCLOAK_ID, "John", "Doe", "john@example.com");
        employee = new Employee(EMPLOYEE_ID, "John", "Doe", "john@example.com", KEYCLOAK_ID);
        skill = new Skill(SKILL_ID, "Python");

        lenient().when(integration.getEmployeeByKeycloakId(KEYCLOAK_ID)).thenReturn(Optional.of(employee));
        lenient().when(integration.findSkillsByIds(Set.of(SKILL_ID))).thenReturn(List.of(skill));
    }

    @Test
    void saveCompetences_twentyChanges_publishesOnce() {
        List<Skill> skills = Stream.generate(() -> new Skill(UUID.randomUUID(), "Skill")).limit(20).toList();
        when(integration.findSkillsByIds(any())).thenReturn(skills);
        when(repository.saveAll(anyList())).thenAnswer(call -> call.getArgument(0));

        ownProfile.saveCompetences(user, skills.stream()
                .map(item -> new Competence(null, null, item.getId(), 3)).toList());

        CompetenceRatedEvent event = publishedEvent();
        assertThat(event.changes()).extracting(CompetenceRatedEvent.Change::skillId)
                .containsExactlyInAnyOrderElementsOf(skills.stream().map(Skill::getId).toList());
        assertThat(event.skills()).hasSize(20);
    }

    @Test
    void saveCompetences_newSkill_insertsACompetence() {
        Competence incoming = new Competence(null, null, SKILL_ID, 3);
        Competence savedEntity = new Competence(UUID.randomUUID(), EMPLOYEE_ID, SKILL_ID, 3);

        when(repository.findByEmployeeId(EMPLOYEE_ID)).thenReturn(List.of());
        when(repository.saveAll(anyList())).thenReturn(List.of(savedEntity));

        ownProfile.saveCompetences(user, List.of(incoming));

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

        ownProfile.saveCompetences(user, List.of(incoming));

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

        ownProfile.saveCompetences(user, List.of(new Competence(null, null, SKILL_ID, 3)));

        CompetenceRatedEvent published = publishedEvent();
        assertThat(published.eventId()).isNotNull();
        assertThat(published.ratedAt()).isBetween(before, Instant.now());
        assertThat(published.employeeId()).isEqualTo(EMPLOYEE_ID);
        assertThat(published.firstName()).isEqualTo("John");
        assertThat(published.lastName()).isEqualTo("Doe");
        assertThat(published.email()).isEqualTo("john@example.com");
        assertThat(published.changes().getFirst().skillId()).isEqualTo(SKILL_ID);
        assertThat(published.skills().getFirst().skillName()).isEqualTo("Python");
        assertThat(published.changes().getFirst().previousRating()).isNull();
        assertThat(published.skills().getFirst().rating()).isEqualTo(3);
    }

    @Test
    void saveCompetences_changedRating_publishesThePreviousAndTheNewRating() {
        UUID existingId = UUID.randomUUID();
        when(repository.findByEmployeeId(EMPLOYEE_ID))
                .thenReturn(List.of(new Competence(existingId, EMPLOYEE_ID, SKILL_ID, 2)));
        when(repository.saveAll(anyList()))
                .thenReturn(List.of(new Competence(existingId, EMPLOYEE_ID, SKILL_ID, 5)));

        ownProfile.saveCompetences(user, List.of(new Competence(null, null, SKILL_ID, 5)));

        assertThat(publishedEvent().changes().getFirst().previousRating()).isEqualTo(2);
        assertThat(publishedEvent().skills().getFirst().rating()).isEqualTo(5);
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

        ownProfile.saveCompetences(user, List.of(new Competence(null, null, SKILL_ID, 5)));

        // The skill the catalog no longer has is not the employee's any more
        assertThat(publishedEvent().skills()).containsExactly(
                new CompetenceRatedEvent.RatedSkill(javaId, "Java", 4),
                new CompetenceRatedEvent.RatedSkill(SKILL_ID, "Python", 5));
    }

    @Test
    void saveCompetences_severalSkillsInOneRequest_publishesTheFinalProfile() {
        UUID javaId = UUID.randomUUID();
        UUID dockerId = UUID.randomUUID();
        when(integration.findSkillsByIds(Set.of(javaId, dockerId)))
                .thenReturn(List.of(new Skill(javaId, "Java"), new Skill(dockerId, "Docker")));
        when(repository.findByEmployeeId(EMPLOYEE_ID)).thenReturn(List.of());
        when(repository.saveAll(anyList())).thenReturn(List.of(
                new Competence(UUID.randomUUID(), EMPLOYEE_ID, javaId, 4),
                new Competence(UUID.randomUUID(), EMPLOYEE_ID, dockerId, 3)));

        ownProfile.saveCompetences(user, List.of(
                new Competence(null, null, javaId, 4), new Competence(null, null, dockerId, 3)));

        assertThat(publishedEvent().skills()).containsExactly(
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
        when(repository.save(any())).thenAnswer(call -> call.getArgument(0));

        ownProfile.updateCompetenceRating(user, own.getId(), 5);

        verify(integration, times(1)).findSkillsByIds(any());
        assertThat(publishedEvent().skills()).containsExactly(
                new CompetenceRatedEvent.RatedSkill(javaId, "Java", 4),
                new CompetenceRatedEvent.RatedSkill(SKILL_ID, "Python", 5));
    }

    @Test
    void saveCompetences_skillAddedDuringLookup_includesItInTheEvent() {
        UUID other = UUID.randomUUID();
        when(repository.findByEmployeeId(EMPLOYEE_ID)).thenReturn(List.of())
                .thenReturn(List.of(new Competence(UUID.randomUUID(), EMPLOYEE_ID, other, 4)));
        when(integration.findSkillsByIds(Set.of(SKILL_ID, other))).thenReturn(List.of(skill, new Skill(other, "Java")));
        when(repository.saveAll(anyList())).thenReturn(List.of(new Competence(UUID.randomUUID(), EMPLOYEE_ID, SKILL_ID, 4)));

        ownProfile.saveCompetences(user, List.of(new Competence(null, null, SKILL_ID, 4)));

        assertThat(publishedEvent().skills()).containsExactly(
                new CompetenceRatedEvent.RatedSkill(other, "Java", 4),
                new CompetenceRatedEvent.RatedSkill(SKILL_ID, "Python", 4));
    }

    @Test
    void saveCompetences_skillDeletedDuringSave_removesItFromTheResponseAndEvents() {
        UUID other = UUID.randomUUID();
        Competence removed = new Competence(UUID.randomUUID(), EMPLOYEE_ID, SKILL_ID, 3);
        Competence kept = new Competence(UUID.randomUUID(), EMPLOYEE_ID, other, 4);
        when(repository.findByEmployeeId(EMPLOYEE_ID)).thenReturn(List.of(removed));
        when(integration.findSkillsByIds(Set.of(SKILL_ID, other)))
                .thenReturn(List.of(skill, new Skill(other, "Java")))
                .thenReturn(List.of(new Skill(other, "Java")));
        Competence changed = new Competence(removed.getId(), EMPLOYEE_ID, SKILL_ID, 4);
        when(repository.saveAll(anyList())).thenReturn(List.of(changed, kept));

        List<Competence> result = ownProfile.saveCompetences(user, List.of(changed, kept));

        assertThat(result).containsExactly(kept);
        verify(repository).delete(changed);
        assertThat(publishedEvent().skills()).containsExactly(new CompetenceRatedEvent.RatedSkill(other, "Java", 4));
    }

    @Test
    void saveCompetences_unchangedRating_publishesNothing() {
        UUID existingId = UUID.randomUUID();
        when(repository.findByEmployeeId(EMPLOYEE_ID))
                .thenReturn(List.of(new Competence(existingId, EMPLOYEE_ID, SKILL_ID, 2)));
        when(repository.saveAll(anyList()))
                .thenReturn(List.of(new Competence(existingId, EMPLOYEE_ID, SKILL_ID, 2)));

        ownProfile.saveCompetences(user, List.of(new Competence(null, null, SKILL_ID, 2)));

        verifyNoInteractions(producer);
    }

    @Test
    void saveCompetences_publishFails_answersTheSavedCompetencesAndLogsTheLostEvent(CapturedOutput output) {
        Competence savedEntity = new Competence(UUID.randomUUID(), EMPLOYEE_ID, SKILL_ID, 3);
        when(repository.findByEmployeeId(EMPLOYEE_ID)).thenReturn(List.of());
        when(repository.saveAll(anyList())).thenReturn(List.of(savedEntity));
        doThrow(new IllegalStateException("broker down")).when(producer).publishCompetenceRated(any());

        List<Competence> result = ownProfile.saveCompetences(user, List.of(new Competence(null, null, SKILL_ID, 3)));

        assertThat(result).containsExactly(savedEntity);
        assertThat(output.getAll()).contains("ERROR").contains("Lost CompetenceRatedEvent").contains(SKILL_ID.toString())
                .doesNotContain("John", "Doe", "john@example.com");
    }

    @Test
    void saveCompetences_catalogDownAfterTheSave_answersAndPublishesWhatWasSaved() {
        Competence savedEntity = new Competence(UUID.randomUUID(), EMPLOYEE_ID, SKILL_ID, 3);
        when(integration.findSkillsByIds(Set.of(SKILL_ID)))
                .thenReturn(List.of(skill))
                .thenThrow(new ServiceUnavailableException("skill-catalog-service is down"));
        when(repository.findByEmployeeId(EMPLOYEE_ID)).thenReturn(List.of());
        when(repository.saveAll(anyList())).thenReturn(List.of(savedEntity));

        List<Competence> result = ownProfile.saveCompetences(user, List.of(new Competence(null, null, SKILL_ID, 3)));

        assertThat(result).containsExactly(savedEntity);
        verify(repository, never()).delete(any());
        assertThat(publishedEvent().changes().getFirst().skillId()).isEqualTo(SKILL_ID);
    }

    @Test
    void saveCompetences_userHasNoEmployee_createsOne() {
        when(integration.getEmployeeByKeycloakId(KEYCLOAK_ID)).thenReturn(Optional.empty());
        when(integration.createEmployee()).thenReturn(employee);
        when(repository.findByEmployeeId(EMPLOYEE_ID)).thenReturn(List.of());
        when(repository.saveAll(anyList()))
                .thenReturn(List.of(new Competence(UUID.randomUUID(), EMPLOYEE_ID, SKILL_ID, 3)));

        ownProfile.saveCompetences(user, List.of(new Competence(null, null, SKILL_ID, 3)));

        verify(integration).createEmployee();
        verify(repository).saveAll(List.of(new Competence(null, EMPLOYEE_ID, SKILL_ID, 3)));
    }

    @Test
    void getProfile_returnsCompetencesWithSkillNames() {
        UUID competenceId = UUID.randomUUID();
        when(repository.findByEmployeeId(EMPLOYEE_ID))
                .thenReturn(List.of(new Competence(competenceId, EMPLOYEE_ID, SKILL_ID, 4)));

        CompetenceProfile profile = ownProfile.getProfile(user);

        assertThat(profile.employee()).isEqualTo(employee);
        assertThat(profile.competences()).containsExactly(new OwnCompetence(competenceId, "Python", 4, true));
    }

    @Test
    void getProfile_leavesOutACompetenceWhoseSkillIsGone() {
        UUID competenceId = UUID.randomUUID();
        UUID deletedSkillId = UUID.randomUUID();
        when(integration.findSkillsByIds(Set.of(deletedSkillId, SKILL_ID))).thenReturn(List.of(skill));
        when(repository.findByEmployeeId(EMPLOYEE_ID)).thenReturn(List.of(
                new Competence(UUID.randomUUID(), EMPLOYEE_ID, deletedSkillId, 2),
                new Competence(competenceId, EMPLOYEE_ID, SKILL_ID, 4)));

        CompetenceProfile profile = ownProfile.getProfile(user);

        assertThat(profile.competences()).containsExactly(new OwnCompetence(competenceId, "Python", 4, true));
    }

    @Test
    void saveCompetences_unknownSkill_savesNothing() {
        UUID missingSkillId = UUID.randomUUID();
        when(integration.findSkillsByIds(Set.of(SKILL_ID, missingSkillId))).thenReturn(List.of(skill));

        assertThatThrownBy(() -> ownProfile.saveCompetences(user,
                List.of(new Competence(null, null, SKILL_ID, 3), new Competence(null, null, missingSkillId, 3))))
                .isInstanceOfSatisfying(UnknownSkillException.class, error ->
                        assertThat(error.missingSkillIds()).containsExactly(missingSkillId));

        verify(repository, never()).saveAll(anyList());
        verifyNoInteractions(producer);
    }

    @Test
    void getProfile_userHasNoEmployee_returnsEmptyProfile() {
        when(integration.getEmployeeByKeycloakId(KEYCLOAK_ID)).thenReturn(Optional.empty());

        CompetenceProfile profile = ownProfile.getProfile(user);

        assertThat(profile.employee()).isNull();
        assertThat(profile.competences()).isEmpty();
        verifyNoInteractions(repository);
    }

    @Test
    void deleteCompetence_deletesOwnCompetence() {
        Competence own = new Competence(UUID.randomUUID(), EMPLOYEE_ID, SKILL_ID, 3);
        when(repository.findById(own.getId())).thenReturn(Optional.of(own));

        ownProfile.deleteCompetence(user, own.getId());

        verify(repository).delete(own);
    }

    @Test
    void deleteCompetence_refusesAnotherEmployeesCompetence() {
        Competence other = new Competence(UUID.randomUUID(), UUID.randomUUID(), SKILL_ID, 3);
        when(repository.findById(other.getId())).thenReturn(Optional.of(other));

        assertThrows(() -> ownProfile.deleteCompetence(user, other.getId()), ResourceNotFoundException.class);

        verify(repository, never()).delete(any());
    }

    @Test
    void deleteCompetence_reportsMissingCompetence() {
        UUID missing = UUID.randomUUID();
        when(repository.findById(missing)).thenReturn(Optional.empty());

        assertThrows(() -> ownProfile.deleteCompetence(user, missing), ResourceNotFoundException.class);
    }

    @Test
    void deleteCompetence_userHasNoEmployee_reportsNotFound() {
        when(integration.getEmployeeByKeycloakId(KEYCLOAK_ID)).thenReturn(Optional.empty());

        assertThrows(() -> ownProfile.deleteCompetence(user, UUID.randomUUID()), ResourceNotFoundException.class);

        verifyNoInteractions(repository);
    }

    @Test
    void updateCompetenceRating_savesNewRatingOnOwnCompetence() {
        Competence own = new Competence(UUID.randomUUID(), EMPLOYEE_ID, SKILL_ID, 3);
        when(repository.findById(own.getId())).thenReturn(Optional.of(own));
        when(repository.findByEmployeeId(EMPLOYEE_ID)).thenReturn(List.of(own));
        when(repository.save(any())).thenAnswer(call -> call.getArgument(0));

        Competence updated = ownProfile.updateCompetenceRating(user, own.getId(), 5);

        assertThat(updated.getRating()).isEqualTo(5);
        verify(repository).save(new Competence(own.getId(), EMPLOYEE_ID, SKILL_ID, 5));
    }

    @Test
    void updateCompetenceRating_changedRating_publishesThePreviousAndTheNewRating() {
        Competence own = new Competence(UUID.randomUUID(), EMPLOYEE_ID, SKILL_ID, 2);
        when(repository.findById(own.getId())).thenReturn(Optional.of(own));
        when(repository.findByEmployeeId(EMPLOYEE_ID)).thenReturn(List.of(own));
        when(repository.save(any())).thenAnswer(call -> call.getArgument(0));

        ownProfile.updateCompetenceRating(user, own.getId(), 5);

        CompetenceRatedEvent published = publishedEvent();
        assertThat(published.employeeId()).isEqualTo(EMPLOYEE_ID);
        assertThat(published.changes().getFirst().skillId()).isEqualTo(SKILL_ID);
        assertThat(published.skills().getFirst().skillName()).isEqualTo("Python");
        assertThat(published.changes().getFirst().previousRating()).isEqualTo(2);
        assertThat(published.skills().getFirst().rating()).isEqualTo(5);
    }

    @Test
    void updateCompetenceRating_sameRating_savesAndPublishesNothing() {
        Competence own = new Competence(UUID.randomUUID(), EMPLOYEE_ID, SKILL_ID, 3);
        when(repository.findById(own.getId())).thenReturn(Optional.of(own));

        Competence unchanged = ownProfile.updateCompetenceRating(user, own.getId(), 3);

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

        assertThatThrownBy(() -> ownProfile.updateCompetenceRating(user, own.getId(), 5))
                .isInstanceOf(UnknownSkillException.class);

        verify(repository).delete(own);
        verify(repository, never()).save(any());
        verifyNoInteractions(producer);
    }

    @Test
    void updateCompetenceRating_refusesAnotherEmployeesCompetence() {
        Competence other = new Competence(UUID.randomUUID(), UUID.randomUUID(), SKILL_ID, 3);
        when(repository.findById(other.getId())).thenReturn(Optional.of(other));

        assertThrows(() -> ownProfile.updateCompetenceRating(user, other.getId(), 5), ResourceNotFoundException.class);

        verify(repository, never()).save(any());
    }

    @Test
    void updateCompetenceRating_reportsMissingCompetence() {
        UUID missing = UUID.randomUUID();
        when(repository.findById(missing)).thenReturn(Optional.empty());

        assertThrows(() -> ownProfile.updateCompetenceRating(user, missing, 5), ResourceNotFoundException.class);
    }

    @Test
    void saveCompetences_manyCompetences_batchesTheLookups() {
        List<Competence> incoming = Stream.generate(UUID::randomUUID).limit(10)
                .map(skillId -> new Competence(null, null, skillId, 3)).toList();
        when(integration.findSkillsByIds(incoming.stream().map(Competence::getSkillId).collect(Collectors.toSet())))
                .thenReturn(incoming.stream().map(c -> new Skill(c.getSkillId(), "skill")).toList());
        when(repository.findByEmployeeId(EMPLOYEE_ID))
                .thenReturn(List.of(new Competence(UUID.randomUUID(), EMPLOYEE_ID, incoming.getFirst().getSkillId(), 1)));
        when(repository.saveAll(anyList())).thenReturn(List.of());

        ownProfile.saveCompetences(user, incoming);

        verify(repository, never()).findByEmployeeIdAndSkillId(any(), any());
        // Once before the save and once after it, not once per skill
        verify(integration, times(2)).findSkillsByIds(any());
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
