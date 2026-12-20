package com.github.miguelsombrero.osaan.project_service.infrastructure.persistence;

import com.github.miguelsombrero.osaan.project_service.TestcontainersConfiguration;
import com.github.miguelsombrero.osaan.project_service.domain.ProjectRepository;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;

import static org.assertj.core.api.Assertions.assertThat;

// Staging's realm: its users have other subjects than the examples' owners
@SpringBootTest(properties = "spring.security.oauth2.resourceserver.jwt.issuer-uri=https://keycloak.dev.test/realms/osaan-staging")
@Import(TestcontainersConfiguration.class)
class ExampleProjectsStagingIT {

    @Autowired
    private ProjectRepository projects;

    @Autowired
    private JdbcClient jdbc;

    @Autowired
    private Flyway flyway;

    @Test
    void seed_stagingRealm_createsNoExamples() {
        assertThat(flyway.info().current().getVersion().getVersion()).isEqualTo("3");
        assertThat(projects.findByOwner(ExampleProjectsIT.MIKKO)).isEmpty();
        assertThat(projects.findByOwner(ExampleProjectsIT.SARI)).isEmpty();
        assertThat(jdbc.sql("SELECT count(*) FROM projects").query(Integer.class).single()).isZero();
        assertThat(jdbc.sql("SELECT count(*) FROM project_members").query(Integer.class).single()).isZero();
    }
}
