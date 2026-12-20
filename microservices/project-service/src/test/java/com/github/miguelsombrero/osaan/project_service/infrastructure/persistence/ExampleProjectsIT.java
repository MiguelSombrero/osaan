package com.github.miguelsombrero.osaan.project_service.infrastructure.persistence;

import com.github.miguelsombrero.osaan.project_service.TestcontainersConfiguration;
import com.github.miguelsombrero.osaan.project_service.application.Availability;
import com.github.miguelsombrero.osaan.project_service.application.ProjectStaffing;
import com.github.miguelsombrero.osaan.project_service.domain.Project;
import com.github.miguelsombrero.osaan.project_service.domain.ProjectRepository;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;

// The dev realm, which local runs and dev use: the owners' subjects are those of mikko and sari there
@SpringBootTest(properties = "spring.security.oauth2.resourceserver.jwt.issuer-uri=https://keycloak.dev.test/realms/osaan")
@Import(TestcontainersConfiguration.class)
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class ExampleProjectsIT {

    static final String MIKKO = "a1b2c3d4-0002-4000-a000-000000000002";
    static final String SARI = "a1b2c3d4-0005-4000-a000-000000000005";
    static final UUID JARI = UUID.fromString("b52f3c8d-43af-4e6e-8dfc-6a3c2f19c8a4");
    static final UUID KAISA = UUID.fromString("f2b3c4d5-e6f7-48a9-b0c1-d2e3f4a5b6c7");
    static final UUID TIMO = UUID.fromString("a3c4d5e6-f7a8-49b0-c1d2-e3f4a5b6c7d8");

    @Autowired
    private ProjectRepository projects;

    @Autowired
    private ProjectStaffing staffing;

    @Autowired
    private Flyway flyway;

    @Test
    @Order(1)
    void seed_eachExampleOwner_hasTheirOwnRoster() {
        assertThat(roster(MIKKO)).isEqualTo(Map.of("Project A", Map.of(JARI, 100, KAISA, 80, TIMO, 50)));
        assertThat(roster(SARI)).isEqualTo(Map.of("Project B", Map.of(KAISA, 20, TIMO, 50)));
        assertThat(staffing.availability(List.of(JARI, KAISA, TIMO))).extracting(Availability::free).containsExactly(0, 0, 0);
    }

    // A restart runs Flyway again on the same database
    @Test
    @Order(2)
    void seed_exampleDeletedByItsOwner_isNotRecreatedOnRestart() {
        UUID projectA = projects.findByOwner(MIKKO).getFirst().id();
        assertThat(projects.delete(projectA, MIKKO)).isTrue();

        assertThat(flyway.migrate().migrationsExecuted).isZero();

        assertThat(projects.findByOwner(MIKKO)).isEmpty();
    }

    static Map<String, Map<UUID, Integer>> rosterOf(List<Project> owned) {
        return owned.stream().collect(Collectors.toMap(project -> project.details().name(),
                project -> project.members().stream().collect(Collectors.toMap(
                        member -> member.employeeId(), member -> member.allocation().percent()))));
    }

    private Map<String, Map<UUID, Integer>> roster(String owner) {
        return rosterOf(projects.findByOwner(owner));
    }
}
