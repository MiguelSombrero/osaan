package com.github.miguelsombrero.osaan.competence_profile_service.infrastructure.messaging;

import com.github.miguelsombrero.osaan.competence_profile_service.application.model.Employee;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.Skill;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.CompetenceDirectoryPort;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.ManageOwnProfilePort;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.Competence;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.repository.CompetenceRepository;
import com.github.miguelsombrero.osaan.core.security.AuthenticatedUser;
import io.micrometer.tracing.Tracer;
import io.micrometer.tracing.propagation.Propagator;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.cloud.stream.function.StreamBridge;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.FilterType;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.junit.jupiter.SpringJUnitConfig;

import java.time.Duration;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.function.Function;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertTimeoutPreemptively;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.when;

@SpringJUnitConfig(ProfilePublicationIT.class)
@ExtendWith(OutputCaptureExtension.class)
@Import(CompetenceEventProducer.class)
@ComponentScan(basePackages = "com.github.miguelsombrero.osaan.competence_profile_service.application.service", useDefaultFilters = false,
        includeFilters = @ComponentScan.Filter(type = FilterType.ASSIGNABLE_TYPE, classes = ManageOwnProfilePort.class))
class ProfilePublicationIT {

    @Autowired
    private ManageOwnProfilePort profile;

    @MockitoBean
    private CompetenceRepository repository;

    @MockitoBean
    private CompetenceDirectoryPort directory;

    @MockitoBean
    private StreamBridge bridge;

    @MockitoBean
    private Tracer tracer;

    @MockitoBean
    private Propagator propagator;

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void saveCompetences_connectionOrConfirmStalls_returnsSavedSkillAndLogsLoss(boolean connecting, CapturedOutput output) {
        UUID owner = UUID.randomUUID();
        UUID skill = UUID.randomUUID();
        AuthenticatedUser user = new AuthenticatedUser("subject", "John", "Doe", "john@example.com");
        Competence saved = new Competence(UUID.randomUUID(), owner, skill, 3);
        when(directory.getEmployeeByKeycloakId("subject")).thenReturn(Optional.of(
                new Employee(owner, "John", "Doe", "john@example.com", "subject")));
        when(directory.findSkillsByIds(Set.of(skill))).thenReturn(List.of(new Skill(skill, "Java")));
        when(repository.withRatingsLocked(eq(owner), any())).thenAnswer(call -> {
            Function<List<Competence>, Object> write = call.getArgument(1);
            return write.apply(List.of());
        });
        when(repository.saveAll(anyList())).thenReturn(List.of(saved));
        when(bridge.send(eq(CompetenceEventProducer.BINDING), any())).thenAnswer(call -> {
            if (connecting) {
                new CountDownLatch(1).await();
            }
            return true;
        });

        assertTimeoutPreemptively(Duration.ofSeconds(3), () -> {
            assertThat(profile.saveCompetences(user, List.of(new Competence(null, null, skill, 3))))
                    .containsExactly(saved);
            assertThat(output.getAll()).contains("Lost CompetenceRatedEvent", owner.toString(), skill.toString());
        });
    }
}
