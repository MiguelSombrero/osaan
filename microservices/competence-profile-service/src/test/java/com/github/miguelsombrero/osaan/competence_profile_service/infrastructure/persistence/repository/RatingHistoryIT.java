package com.github.miguelsombrero.osaan.competence_profile_service.infrastructure.persistence.repository;

import com.github.miguelsombrero.osaan.competence_profile_service.TestcontainersConfiguration;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.ManageOwnProfilePort;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.ReadCompetencesPort;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.Competence;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.RatingHistory;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.repository.CompetenceRepository;
import com.github.miguelsombrero.osaan.core.security.AuthenticatedUser;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.cloud.stream.binder.test.EnableTestBinder;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(properties = {
        "app.auth.disabled=true",
        "employee.service.url=http://localhost:0",
        "skill.service.url=http://localhost:0"
})
@EnableTestBinder
@Import(TestcontainersConfiguration.class)
class RatingHistoryIT {

    private static final AuthenticatedUser MANAGER = new AuthenticatedUser("manager", null, null, null);

    /** The two ways a rating is written: one competence, and several at once. */
    enum Save {
        ONE, SEVERAL;

        void rating(CompetenceRepository repository, Competence competence, int rating) {
            Competence rated = new Competence(
                    competence.getId(), competence.getEmployeeId(), competence.getSkillId(), rating);
            if (this == ONE) {
                repository.save(rated);
            } else {
                repository.saveAll(List.of(rated));
            }
        }
    }

    @Autowired
    private CompetenceRepository repository;

    @Autowired
    private ReadCompetencesPort competences;

    @Autowired
    private ManageOwnProfilePort ownProfile;

    @Autowired
    private JdbcClient jdbc;

    private final UUID employeeId = UUID.randomUUID();

    @ParameterizedTest
    @EnumSource(Save.class)
    void save_ratingUpAndDown_keepsEachLevelWithItsTime(Save save) {
        Instant before = Instant.now().minusSeconds(60);
        Competence competence = rated(2);
        daysPass(competence);
        save.rating(repository, competence, 4);
        daysPass(competence);
        save.rating(repository, competence, 1);

        assertThat(history(competence)).extracting(RatingHistory.Rating::rating).containsExactly(2, 4, 1);
        assertThat(history(competence).getLast().ratedAt()).isBetween(before, Instant.now().plusSeconds(60));
    }

    @ParameterizedTest
    @EnumSource(Save.class)
    void save_sameRatingAgain_addsNothing(Save save) {
        Competence competence = rated(3);
        daysPass(competence);

        save.rating(repository, competence, 3);

        assertThat(entries(competence)).isEqualTo(1);
    }

    @Test
    void save_secondChangeOnOneDay_replacesTheFirst() {
        Competence competence = rated(2);
        daysPass(competence);

        Save.ONE.rating(repository, competence, 3);
        Save.SEVERAL.rating(repository, competence, 5);

        assertThat(history(competence)).extracting(RatingHistory.Rating::rating).containsExactly(2, 5);
    }

    // The clock cannot be set, so this calls what the trigger calls. Both instants are on one day in UTC
    @Test
    void record_changeJustAfterMidnightInFinland_isANewDay() {
        Competence competence = rated(1);
        jdbc.sql("DELETE FROM competence_rating_history WHERE competence_id = ?").param(competence.getId()).update();

        record(competence, 2, "2026-01-10T23:59:00+02:00");
        record(competence, 3, "2026-01-11T00:01:00+02:00");
        record(competence, 4, "2026-01-11T00:30:00+02:00");

        assertThat(history(competence)).containsExactly(
                new RatingHistory.Rating(2, Instant.parse("2026-01-10T21:59:00Z")),
                new RatingHistory.Rating(4, Instant.parse("2026-01-10T22:30:00Z")));
    }

    @Test
    void history_dayEndingAtTheLevelBefore_isNotReturned() {
        Competence competence = rated(2);
        daysPass(competence);
        Save.ONE.rating(repository, competence, 4);
        Save.ONE.rating(repository, competence, 2);

        assertThat(history(competence)).extracting(RatingHistory.Rating::rating).containsExactly(2);
    }

    @Test
    void delete_competence_removesItsHistory() {
        Competence competence = rated(2);

        repository.delete(competence);

        assertThat(entries(competence)).isZero();
    }

    @Test
    void removeCompetencesOfSkill_deletedSkill_leavesNoHistory() {
        Competence competence = rated(2);
        daysPass(competence);
        Save.ONE.rating(repository, competence, 3);

        ownProfile.removeCompetencesOfSkill(competence.getSkillId());

        assertThat(entries(competence)).isZero();
    }

    private Competence rated(int rating) {
        return repository.save(new Competence(null, employeeId, UUID.randomUUID(), rating));
    }

    // Moves what is recorded back, so that the next change falls on a later day
    private void daysPass(Competence competence) {
        jdbc.sql("UPDATE competence_rating_history SET rated_at = rated_at - INTERVAL '2 days' WHERE competence_id = ?")
                .param(competence.getId())
                .update();
    }

    private void record(Competence competence, int rating, String at) {
        jdbc.sql("SELECT record_competence_rating(?, ?, ?::timestamptz)")
                .params(competence.getId(), rating, at)
                .query()
                .listOfRows();
    }

    private List<RatingHistory.Rating> history(Competence competence) {
        return competences.getRatingHistory(MANAGER, true, employeeId).stream()
                .filter(h -> h.competenceId().equals(competence.getId()))
                .findFirst()
                .orElseThrow()
                .ratings();
    }

    private int entries(Competence competence) {
        return jdbc.sql("SELECT count(*) FROM competence_rating_history WHERE competence_id = ?")
                .param(competence.getId())
                .query(Integer.class)
                .single();
    }
}
