package com.github.miguelsombrero.osaan.competence_profile_service.infrastructure.persistence.repository;

import com.github.miguelsombrero.osaan.competence_profile_service.TestcontainersConfiguration;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationVersion;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.cloud.stream.binder.test.EnableTestBinder;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;

import static org.assertj.core.api.Assertions.assertThat;

// Staging's realm. Migrated up to what the release before holds, then to the latest, as an upgrade does
@SpringBootTest(properties = {
        "spring.security.oauth2.resourceserver.jwt.issuer-uri=https://keycloak.dev.test/realms/osaan-staging",
        "spring.flyway.target=2",
        "employee.service.url=http://localhost:0",
        "skill.service.url=http://localhost:0"
})
@EnableTestBinder
@Import(TestcontainersConfiguration.class)
class ExampleHistoryStagingIT {

    @Autowired
    private Flyway flyway;

    @Autowired
    private JdbcClient jdbc;

    @Test
    void migrate_stagingRealm_startsEveryCompetencesHistoryWithItsRatingAndNoExamples() {
        Flyway.configure().configuration(flyway.getConfiguration()).target(MigrationVersion.LATEST).load().migrate();

        // Every competence has exactly one entry, at its rating and time; most seeded ones have no time
        assertThat(jdbc.sql("""
                        SELECT count(*) FROM competences c WHERE (
                            SELECT count(*) FROM competence_rating_history h WHERE h.competence_id = c.id) <> 1
                          OR NOT EXISTS (SELECT 1 FROM competence_rating_history h WHERE h.competence_id = c.id
                            AND h.rating = c.rating AND h.rated_at IS NOT DISTINCT FROM c.rated_at)""")
                .query(Integer.class).single()).isZero();
        assertThat(jdbc.sql("SELECT count(rated_at) FROM competence_rating_history").query(Integer.class).single())
                .isPositive()
                .isLessThan(jdbc.sql("SELECT count(*) FROM competence_rating_history").query(Integer.class).single());
    }
}
