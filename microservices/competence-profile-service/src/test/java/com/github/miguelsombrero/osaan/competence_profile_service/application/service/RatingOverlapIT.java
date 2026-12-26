package com.github.miguelsombrero.osaan.competence_profile_service.application.service;

import com.github.miguelsombrero.osaan.competence_profile_service.TestcontainersConfiguration;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.Employee;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.Skill;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.CompetenceDirectoryPort;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.CompetenceEventPublisher;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.ManageOwnProfilePort;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.Competence;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.repository.CompetenceRepository;
import com.github.miguelsombrero.osaan.core.event.CompetenceRatedEvent;
import com.github.miguelsombrero.osaan.core.exception.ResourceNotFoundException;
import com.github.miguelsombrero.osaan.core.security.AuthenticatedUser;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.cloud.stream.binder.test.EnableTestBinder;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@SpringBootTest(properties = {"app.auth.disabled=true", "employee.service.url=http://localhost:0",
        "skill.service.url=http://localhost:0"})
@EnableTestBinder
@Import(TestcontainersConfiguration.class)
class RatingOverlapIT {

    @Autowired
    private CompetenceRepository repository;

    @Autowired
    private ManageOwnProfilePort profile;

    @MockitoBean
    private CompetenceDirectoryPort directory;

    @MockitoBean
    private CompetenceEventPublisher events;

    private final UUID employee = UUID.randomUUID();
    private final AuthenticatedUser user = new AuthenticatedUser(employee.toString(), "Anna", "Test", "anna@example.com");
    private final Skill javaSkill = new Skill(UUID.randomUUID(), "Java");
    private final Skill docker = new Skill(UUID.randomUUID(), "Docker");
    private Competence first;

    @BeforeEach
    void setUp() {
        when(directory.getEmployeeByKeycloakId(user.keycloakId())).thenReturn(Optional.of(
                new Employee(employee, user.firstName(), user.lastName(), user.email(), user.keycloakId())));
        first = repository.save(new Competence(null, employee, javaSkill.getId(), 3));
    }

    @Test
    void updateCompetenceRating_removedDuringLookup_returnsNotFoundWithoutPublishing() {
        when(directory.findSkillsByIds(any())).thenAnswer(call -> {
            repository.delete(first);
            return List.of(javaSkill);
        });

        assertThatThrownBy(() -> profile.updateCompetenceRating(user, first.getId(), 4))
                .isInstanceOf(ResourceNotFoundException.class);
        assertThat(repository.findByEmployeeId(employee)).isEmpty();
        verifyNoInteractions(events);
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void saveCompetences_overlappingRatings_onlyOneEventMeetsBothMinimums(boolean bulk) throws Exception {
        Competence second = repository.save(new Competence(null, employee, docker.getId(), 3));
        CyclicBarrier lookups = new CyclicBarrier(2);
        AtomicInteger calls = new AtomicInteger();
        when(directory.findSkillsByIds(any())).thenAnswer(call -> {
            if (calls.incrementAndGet() <= 2) {
                lookups.await(10, TimeUnit.SECONDS);
            }
            return List.of(javaSkill, docker);
        });

        try (ExecutorService executor = Executors.newFixedThreadPool(2)) {
            CompletableFuture<Void> one = CompletableFuture.runAsync(() -> change(first, bulk), executor);
            CompletableFuture<Void> two = CompletableFuture.runAsync(() -> change(second, bulk), executor);
            CompletableFuture.allOf(one, two).get(20, TimeUnit.SECONDS);
        }

        ArgumentCaptor<CompetenceRatedEvent> captured = ArgumentCaptor.captor();
        verify(events, times(2)).publishCompetenceRated(captured.capture());
        assertThat(captured.getAllValues()).filteredOn(event -> event.skills().containsAll(List.of(
                new CompetenceRatedEvent.RatedSkill(javaSkill.getId(), "Java", 4),
                new CompetenceRatedEvent.RatedSkill(docker.getId(), "Docker", 4)))).hasSize(1);
    }

    private void change(Competence competence, boolean bulk) {
        if (bulk) {
            profile.saveCompetences(user, List.of(new Competence(null, null, competence.getSkillId(), 4)));
        } else {
            profile.updateCompetenceRating(user, competence.getId(), 4);
        }
    }
}
