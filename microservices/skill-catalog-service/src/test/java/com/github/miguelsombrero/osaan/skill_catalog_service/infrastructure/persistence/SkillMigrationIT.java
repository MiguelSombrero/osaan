package com.github.miguelsombrero.osaan.skill_catalog_service.infrastructure.persistence;

import com.github.miguelsombrero.osaan.core.testcontainers.ComposeImages;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

import static org.assertj.core.api.Assertions.assertThat;

@Testcontainers
class SkillMigrationIT {

    @Container
    private static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer(ComposeImages.of("postgres"));

    @Test
    void migration_skillsFromBeforeAndFromThePreviousRelease_areApprovedAdminSkills() {
        DriverManagerDataSource dataSource = new DriverManagerDataSource(
                POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword());
        JdbcTemplate jdbc = new JdbcTemplate(dataSource);
        Flyway.configure().dataSource(dataSource).target("2").load().migrate();
        jdbc.update("INSERT INTO skills (name) VALUES ('before the migration')");

        Flyway.configure().dataSource(dataSource).load().migrate();
        // The insert the previous release makes
        jdbc.update("INSERT INTO skills (name) VALUES ('after the migration')");

        assertThat(jdbc.queryForList("SELECT DISTINCT source || ' ' || approved FROM skills", String.class))
                .containsExactly("ADMIN true");
    }
}
