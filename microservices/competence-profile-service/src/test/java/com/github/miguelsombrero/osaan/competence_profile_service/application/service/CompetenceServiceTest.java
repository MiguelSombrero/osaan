package com.github.miguelsombrero.osaan.competence_profile_service.application.service;

import com.github.miguelsombrero.osaan.competence_profile_service.application.model.Employee;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.EmployeeSearchResult;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.Skill;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.CompetenceDirectoryPort;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.SkillEventPublisher;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.Competence;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.repository.CompetenceRepository;
import com.github.miguelsombrero.osaan.core.event.SkillCreatedEvent;
import com.github.miguelsombrero.osaan.core.security.AuthenticatedUser;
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
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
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
        lenient().when(integration.findSkillById(SKILL_ID)).thenReturn(skill);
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
}
