package com.github.miguelsombrero.osaan.competence_profile_service.infrastructure.persistence.repository;

import com.github.miguelsombrero.osaan.competence_profile_service.TestcontainersConfiguration;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.Competence;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.repository.CompetenceRepository;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.output.MigrateResult;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.cloud.stream.binder.test.EnableTestBinder;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(properties = {
        "app.auth.disabled=true",
        "employee.service.url=http://localhost:0",
        "skill.service.url=http://localhost:0"
})
@EnableTestBinder
@Import(TestcontainersConfiguration.class)
class CompetenceMigrationsIT {

    // The seeded competence of Anna Korhonen in java
    private static final UUID SEEDED_ID = UUID.fromString("10101010-aaaa-bbbb-cccc-111111111111");
    private static final UUID ANNA = UUID.fromString("f3c2aab1-5e72-4bfa-b6d2-9c1f5e8b32d1");
    private static final UUID JAVA = UUID.fromString("a3f8c2de-4b19-4f7d-9c72-6a0f4b1d93c5");

    @Autowired
    private Flyway flyway;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private CompetenceRepository repository;

    // A restart runs Flyway again on the same database
    @Test
    void migrate_seededCompetenceReplacedByUser_keepsTheUsersRow() {
        assertThat(repository.findById(SEEDED_ID)).isPresent();
        jdbcTemplate.update("DELETE FROM competences WHERE id = ?", SEEDED_ID);
        Competence replacement = repository.save(new Competence(null, ANNA, JAVA, 4));

        MigrateResult result = flyway.migrate();

        assertThat(result.success).isTrue();
        assertThat(result.migrationsExecuted).isZero();
        assertThat(repository.findById(SEEDED_ID)).isEmpty();
        assertThat(repository.findByEmployeeIdAndSkillId(ANNA, JAVA))
                .hasValueSatisfying(kept -> {
                    assertThat(kept.getId()).isEqualTo(replacement.getId());
                    assertThat(kept.getRating()).isEqualTo(4);
                });
    }
}
