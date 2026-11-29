package com.github.miguelsombrero.osaan.competence_profile_service.application.service;

import com.github.miguelsombrero.osaan.competence_profile_service.application.model.CompetenceDetail;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.CompetenceProfile;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.Employee;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.EmployeeSearchResult;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.Skill;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.CompetenceDirectoryPort;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.SkillEventPublisher;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.Competence;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.repository.CompetenceRepository;
import com.github.miguelsombrero.osaan.core.event.SkillCreatedEvent;
import com.github.miguelsombrero.osaan.core.exception.ResourceNotFoundException;
import com.github.miguelsombrero.osaan.core.security.AuthenticatedUser;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CompetenceServiceTest {

    @Mock
    private CompetenceRepository repository;

    @Mock
    private CompetenceDirectoryPort integration;

    @Mock
    private SkillEventPublisher producer;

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
        lenient().when(integration.findSkillById(SKILL_ID)).thenReturn(Optional.of(skill));
        lenient().doNothing().when(producer).publishSkillCreatedEvent(any(SkillCreatedEvent.class));
    }

    @Test
    void searchBySkillAndRating_returnsEmptyList_whenSkillNotFound() {
        when(integration.findSkillByName("spring boot"))
                .thenThrow(new ResponseStatusException(HttpStatus.NOT_FOUND));

        List<EmployeeSearchResult> result = service.searchBySkillAndRating("spring boot", Optional.empty());

        assertThat(result).isEmpty();
    }

    @Test
    void saveCompetences_insertsNewEntity_whenNoExistingCompetenceForSkill() {
        Competence incoming = new Competence(null, null, SKILL_ID, 3);
        Competence savedEntity = new Competence(UUID.randomUUID(), EMPLOYEE_ID, SKILL_ID, 3);

        when(repository.findByEmployeeIdAndSkillId(EMPLOYEE_ID, SKILL_ID)).thenReturn(Optional.empty());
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
    void saveCompetences_updatesExistingEntity_whenCompetenceAlreadyExistsForSkill() {
        UUID existingId = UUID.randomUUID();
        Competence incoming = new Competence(null, null, SKILL_ID, 4);
        Competence existingEntity = new Competence(existingId, EMPLOYEE_ID, SKILL_ID, 3);
        Competence savedEntity = new Competence(existingId, EMPLOYEE_ID, SKILL_ID, 4);

        when(repository.findByEmployeeIdAndSkillId(EMPLOYEE_ID, SKILL_ID)).thenReturn(Optional.of(existingEntity));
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
    void saveCompetences_publishesEventWithEmployeeInfo() {
        Competence incoming = new Competence(null, null, SKILL_ID, 3);
        Competence savedEntity = new Competence(UUID.randomUUID(), EMPLOYEE_ID, SKILL_ID, 3);

        when(repository.findByEmployeeIdAndSkillId(EMPLOYEE_ID, SKILL_ID)).thenReturn(Optional.empty());
        when(repository.saveAll(anyList())).thenReturn(List.of(savedEntity));

        service.saveCompetences(user, List.of(incoming));

        ArgumentCaptor<SkillCreatedEvent> eventCaptor = ArgumentCaptor.captor();
        verify(producer).publishSkillCreatedEvent(eventCaptor.capture());

        SkillCreatedEvent published = eventCaptor.getValue();
        assertThat(published.skill()).isEqualTo("Python");
        assertThat(published.rating()).isEqualTo(3);
        assertThat(published.firstName()).isEqualTo("John");
        assertThat(published.lastName()).isEqualTo("Doe");
        assertThat(published.email()).isEqualTo("john@example.com");
    }

    @Test
    void saveCompetences_upserts_whenSameSkillSavedTwiceWithDifferentRatings() {
        UUID existingId = UUID.randomUUID();

        // First save — no existing entity, so id stays null → INSERT
        Competence firstSave = new Competence(null, null, SKILL_ID, 3);
        Competence firstSaved = new Competence(existingId, EMPLOYEE_ID, SKILL_ID, 3);

        when(repository.findByEmployeeIdAndSkillId(EMPLOYEE_ID, SKILL_ID)).thenReturn(Optional.empty());
        when(repository.saveAll(anyList())).thenReturn(List.of(firstSaved));

        service.saveCompetences(user, List.of(firstSave));

        // Second save — existing entity found, so id is set → UPDATE
        Competence secondSave = new Competence(null, null, SKILL_ID, 4);
        Competence secondSaved = new Competence(existingId, EMPLOYEE_ID, SKILL_ID, 4);

        when(repository.findByEmployeeIdAndSkillId(EMPLOYEE_ID, SKILL_ID)).thenReturn(Optional.of(firstSaved));
        when(repository.saveAll(anyList())).thenReturn(List.of(secondSaved));

        List<Competence> result = service.saveCompetences(user, List.of(secondSave));

        // The second result has the same id (updated, not duplicated) and the new rating
        assertThat(result).hasSize(1);
        assertThat(result.get(0).getId()).isEqualTo(existingId);
        assertThat(result.get(0).getRating()).isEqualTo(4);

        // saveAll called once per invocation, never with duplicate entries
        verify(repository, times(2)).saveAll(anyList());

        // On the second call the entity passed to saveAll had the existing id set
        ArgumentCaptor<List<Competence>> secondCaptor = ArgumentCaptor.captor();
        verify(repository, times(2)).saveAll(secondCaptor.capture());
        List<List<Competence>> allCalls = secondCaptor.getAllValues();
        List<Competence> secondCallEntities = allCalls.get(1);
        assertThat(secondCallEntities).hasSize(1);
        assertThat(secondCallEntities.get(0).getId()).isEqualTo(existingId);
    }

    @Test
    void saveCompetences_createsEmployee_whenUserHasNoneYet() {
        when(integration.getEmployeeByKeycloakId(KEYCLOAK_ID)).thenReturn(Optional.empty());
        when(integration.createEmployee(user)).thenReturn(employee);
        when(repository.findByEmployeeIdAndSkillId(EMPLOYEE_ID, SKILL_ID)).thenReturn(Optional.empty());
        when(repository.saveAll(anyList()))
                .thenReturn(List.of(new Competence(UUID.randomUUID(), EMPLOYEE_ID, SKILL_ID, 3)));

        service.saveCompetences(user, List.of(new Competence(null, null, SKILL_ID, 3)));

        verify(integration).createEmployee(user);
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
    void removeCompetencesOfSkill_deletesBySkill() {
        service.removeCompetencesOfSkill(SKILL_ID);

        verify(repository).deleteBySkillId(SKILL_ID);
    }

    @Test
    void getProfile_leavesOutACompetenceWhoseSkillIsGone() {
        UUID competenceId = UUID.randomUUID();
        UUID deletedSkillId = UUID.randomUUID();
        when(integration.findSkillById(deletedSkillId)).thenReturn(Optional.empty());
        when(repository.findByEmployeeId(EMPLOYEE_ID)).thenReturn(List.of(
                new Competence(UUID.randomUUID(), EMPLOYEE_ID, deletedSkillId, 2),
                new Competence(competenceId, EMPLOYEE_ID, SKILL_ID, 4)));

        CompetenceProfile profile = service.getProfile(user);

        assertThat(profile.competences()).containsExactly(new CompetenceDetail(competenceId, "Python", 4));
    }

    @Test
    void saveCompetences_savesNothing_whenASkillDoesNotExist() {
        UUID missingSkillId = UUID.randomUUID();
        when(integration.findSkillById(missingSkillId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.saveCompetences(user,
                List.of(new Competence(null, null, SKILL_ID, 3), new Competence(null, null, missingSkillId, 3))))
                .isInstanceOf(ResourceNotFoundException.class);

        verifyNoInteractions(repository, producer);
    }

    @Test
    void getProfile_returnsEmptyProfile_whenUserHasNoEmployee() {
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

        assertStatus(() -> service.deleteCompetence(user, other.getId()), HttpStatus.FORBIDDEN);

        verify(repository, never()).delete(any());
    }

    @Test
    void deleteCompetence_reportsMissingCompetence() {
        UUID missing = UUID.randomUUID();
        when(repository.findById(missing)).thenReturn(Optional.empty());

        assertStatus(() -> service.deleteCompetence(user, missing), HttpStatus.NOT_FOUND);
    }

    @Test
    void deleteCompetence_reportsNotFound_whenUserHasNoEmployee() {
        when(integration.getEmployeeByKeycloakId(KEYCLOAK_ID)).thenReturn(Optional.empty());

        assertStatus(() -> service.deleteCompetence(user, UUID.randomUUID()), HttpStatus.NOT_FOUND);

        verifyNoInteractions(repository);
    }

    @Test
    void updateCompetenceRating_savesNewRatingOnOwnCompetence() {
        Competence own = new Competence(UUID.randomUUID(), EMPLOYEE_ID, SKILL_ID, 3);
        when(repository.findById(own.getId())).thenReturn(Optional.of(own));
        when(repository.save(own)).thenReturn(own);

        Competence updated = service.updateCompetenceRating(user, own.getId(), 5);

        assertThat(updated.getRating()).isEqualTo(5);
        verify(repository).save(own);
    }

    @Test
    void updateCompetenceRating_refusesAnotherEmployeesCompetence() {
        Competence other = new Competence(UUID.randomUUID(), UUID.randomUUID(), SKILL_ID, 3);
        when(repository.findById(other.getId())).thenReturn(Optional.of(other));

        assertStatus(() -> service.updateCompetenceRating(user, other.getId(), 5), HttpStatus.FORBIDDEN);

        verify(repository, never()).save(any());
    }

    @Test
    void updateCompetenceRating_reportsMissingCompetence() {
        UUID missing = UUID.randomUUID();
        when(repository.findById(missing)).thenReturn(Optional.empty());

        assertStatus(() -> service.updateCompetenceRating(user, missing, 5), HttpStatus.NOT_FOUND);
    }

    @Test
    void searchBySkillAndRating_returnsEmployeesAtOrAboveTheRating() {
        when(integration.findSkillByName("python")).thenReturn(skill);
        when(repository.findBySkillIdAndRatingGreaterThanEqual(SKILL_ID, 3))
                .thenReturn(List.of(new Competence(UUID.randomUUID(), EMPLOYEE_ID, SKILL_ID, 4)));
        when(integration.getEmployees(List.of(EMPLOYEE_ID))).thenReturn(List.of(employee));

        List<EmployeeSearchResult> result = service.searchBySkillAndRating("python", Optional.of(3));

        assertThat(result).containsExactly(new EmployeeSearchResult(
                EMPLOYEE_ID, "John", "Doe", "john@example.com",
                List.of(new EmployeeSearchResult.MatchedSkill(SKILL_ID, "Python", 4))));
    }

    @Test
    void searchBySkillAndRating_searchesEveryRating_whenNoneGiven() {
        when(integration.findSkillByName("python")).thenReturn(skill);
        when(repository.findBySkillId(SKILL_ID))
                .thenReturn(List.of(new Competence(UUID.randomUUID(), EMPLOYEE_ID, SKILL_ID, 1)));
        when(integration.getEmployees(List.of(EMPLOYEE_ID))).thenReturn(List.of(employee));

        List<EmployeeSearchResult> result = service.searchBySkillAndRating("python", Optional.empty());

        assertThat(result).hasSize(1);
        verify(repository, never()).findBySkillIdAndRatingGreaterThanEqual(any(), anyInt());
    }

    @Test
    void searchBySkillAndRating_passesOnOtherErrorsFromTheSkillCatalog() {
        when(integration.findSkillByName("python"))
                .thenThrow(new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE));

        assertStatus(() -> service.searchBySkillAndRating("python", Optional.empty()), HttpStatus.SERVICE_UNAVAILABLE);
    }

    private static void assertStatus(ThrowingCallable call, HttpStatus status) {
        assertThatThrownBy(call)
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        e -> assertThat(e.getStatusCode()).isEqualTo(status));
    }
}
