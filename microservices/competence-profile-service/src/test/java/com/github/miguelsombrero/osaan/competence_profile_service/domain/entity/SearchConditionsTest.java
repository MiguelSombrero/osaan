package com.github.miguelsombrero.osaan.competence_profile_service.domain.entity;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.util.List;
import java.util.UUID;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class SearchConditionsTest {

    private static final UUID JAVA_ID = UUID.fromString("bbbbbbbb-0000-0000-0000-00000000000a");

    @ParameterizedTest
    @ValueSource(ints = {0, 6})
    void searchConditions_noneOrSix_isRefused(int count) {
        List<SkillCondition> conditions = Stream.generate(UUID::randomUUID).limit(count)
                .map(id -> new SkillCondition(id, 3)).toList();

        assertThatThrownBy(() -> new SearchConditions(conditions)).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void searchConditions_aSkillListedTwice_isRefused() {
        List<SkillCondition> twice = List.of(new SkillCondition(JAVA_ID, 4), new SkillCondition(JAVA_ID, 2));

        assertThatThrownBy(() -> new SearchConditions(twice)).isInstanceOf(IllegalArgumentException.class);
    }

    // The edges of what is allowed: five conditions, and the lowest and highest minimum ratings
    @Test
    void searchConditions_fiveConditionsAtTheEdgeRatings_areAccepted() {
        List<SkillCondition> five = List.of(
                new SkillCondition(UUID.randomUUID(), 1), new SkillCondition(UUID.randomUUID(), 5),
                new SkillCondition(UUID.randomUUID(), 3), new SkillCondition(UUID.randomUUID(), 2),
                new SkillCondition(UUID.randomUUID(), 4));

        assertThat(new SearchConditions(five).conditions()).isEqualTo(five);
    }

    @ParameterizedTest
    @ValueSource(ints = {0, 6})
    void skillCondition_minimumOutsideOneToFive_isRefused(int rating) {
        assertThatThrownBy(() -> new SkillCondition(JAVA_ID, rating)).isInstanceOf(IllegalArgumentException.class);
    }
}
