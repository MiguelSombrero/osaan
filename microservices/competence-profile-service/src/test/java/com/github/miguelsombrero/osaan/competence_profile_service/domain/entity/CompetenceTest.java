package com.github.miguelsombrero.osaan.competence_profile_service.domain.entity;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;

class CompetenceTest {
    private static final UUID EMPLOYEE = new UUID(0, 1);
    private static final UUID SKILL = new UUID(0, 2);

    @ParameterizedTest
    @ValueSource(ints = {0, 6})
    void constructor_ratingOutsideOneToFive_isRefused(int rating) {
        assertThatIllegalArgumentException().isThrownBy(() -> new Competence(null, EMPLOYEE, SKILL, rating));
    }

    @ParameterizedTest
    @ValueSource(ints = {0, 6})
    void setRating_outsideOneToFive_keepsPreviousRating(int rating) {
        Competence competence = new Competence(null, EMPLOYEE, SKILL, 3);

        assertThatIllegalArgumentException().isThrownBy(() -> competence.setRating(rating));
        assertThat(competence.getRating()).isEqualTo(3);
    }

    @ParameterizedTest
    @ValueSource(ints = {1, 5})
    void setRating_atLimit_acceptsChange(int rating) {
        Competence competence = new Competence(null, EMPLOYEE, SKILL, 3);

        competence.setRating(rating);

        assertThat(competence.getRating()).isEqualTo(rating);
    }
}
