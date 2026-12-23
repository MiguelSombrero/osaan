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

import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

// The dev realm, which local runs and dev use. Migrated up to the history, so that a rating can change
// before the examples are added
@SpringBootTest(properties = {
        "spring.security.oauth2.resourceserver.jwt.issuer-uri=https://keycloak.dev.test/realms/osaan",
        "spring.flyway.target=3",
        "employee.service.url=http://localhost:0",
        "skill.service.url=http://localhost:0"
})
@EnableTestBinder
@Import(TestcontainersConfiguration.class)
class ExampleHistoryIT {

    private static final UUID ALEKSI_JAVA = UUID.fromString("a6000006-0000-4000-8000-000000000001");
    private static final UUID LIISA_JAVA = UUID.fromString("30303030-aaaa-bbbb-cccc-555555555555");
    private static final UUID TIMO_JAVA = UUID.fromString("a8000008-0000-4000-8000-000000000001");

    @Autowired
    private Flyway flyway;

    @Autowired
    private JdbcClient jdbc;

    @Test
    void seed_devRealm_addsAYearOfGrowthAndDeclineEndingAtTheCurrentRating() {
        jdbc.sql("UPDATE competences SET rating = 3 WHERE id = ?").param(TIMO_JAVA).update();

        Flyway.configure().configuration(flyway.getConfiguration()).target(MigrationVersion.LATEST).load().migrate();

        assertThat(levels(ALEKSI_JAVA)).hasSizeGreaterThan(1).isSorted().endsWith(currentRating(ALEKSI_JAVA));
        assertThat(levels(LIISA_JAVA)).hasSizeGreaterThan(1)
                .isSortedAccordingTo((a, b) -> b - a).endsWith(currentRating(LIISA_JAVA));
        assertThat(jdbc.sql("SELECT min(rated_at) < now() - INTERVAL '11 months' FROM competence_rating_history")
                .query(Boolean.class).single()).isTrue();
        // Changed since it was seeded: only what it was at the migration and the change remain
        assertThat(levels(TIMO_JAVA)).containsExactly(2, 3);
    }

    private List<Integer> levels(UUID competenceId) {
        return jdbc.sql("""
                        SELECT rating FROM competence_rating_history WHERE competence_id = ?
                        ORDER BY rated_at NULLS FIRST""")
                .param(competenceId)
                .query(Integer.class)
                .list();
    }

    private int currentRating(UUID competenceId) {
        return jdbc.sql("SELECT rating FROM competences WHERE id = ?")
                .param(competenceId)
                .query(Integer.class)
                .single();
    }
}
