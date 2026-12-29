package com.github.miguelsombrero.osaan.competence_matching_service.domain.entity;

import com.github.miguelsombrero.osaan.core.event.ConditionCases;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class SubscriptionTest {
    private static final UUID SKILL = new UUID(0, 1);

    @ParameterizedTest
    @ValueSource(ints = {0, 6})
    void constructor_conditionCountOutsideOneToFive_isRefused(int count) {
        List<SubscriptionCondition> conditions = IntStream.range(0, count)
                .mapToObj(i -> new SubscriptionCondition(new UUID(0, i), 3)).toList();

        assertThatIllegalArgumentException().isThrownBy(() -> subscription(conditions));
    }

    @Test
    void constructor_sameSkillAtDifferentRatings_isRefused() {
        assertThatIllegalArgumentException().isThrownBy(() -> subscription(List.of(
                new SubscriptionCondition(SKILL, 1), new SubscriptionCondition(SKILL, 5))));
    }

    @ParameterizedTest
    @ValueSource(ints = {0, 6})
    void constructor_minimumOutsideOneToFive_isRefused(int rating) {
        assertThatIllegalArgumentException().isThrownBy(() -> subscription(List.of(
                new SubscriptionCondition(SKILL, 3), new SubscriptionCondition(new UUID(0, 2), rating))));
    }

    @Test
    void constructor_fiveConditionsAtRatingLimits_preservesThemDespiteCallerChanges() {
        List<SubscriptionCondition> conditions = new ArrayList<>();
        IntStream.rangeClosed(1, 5).forEach(i -> conditions.add(new SubscriptionCondition(new UUID(0, i), i)));

        Subscription subscription = subscription(conditions);
        conditions.clear();

        assertThat(subscription.getConditions()).hasSize(5);
        assertThatThrownBy(() -> subscription.getConditions().clear()).isInstanceOf(UnsupportedOperationException.class);
    }

    private static Subscription subscription(List<SubscriptionCondition> conditions) {
        return new Subscription(null, "user", "a@example.com", conditions, null);
    }

    // The cases the search runs too, so a subscription and a search agree on who meets the conditions
    @ParameterizedTest
    @MethodSource("sharedCases")
    void isMetBy_sharedCase_isTrueExactlyWhenThePersonMeetsTheConditions(ConditionCases testCase) {
        Map<String, UUID> skillIds = new HashMap<>();
        Map<UUID, Integer> ratings = new HashMap<>();
        testCase.ratings().forEach((skill, rating) ->
                ratings.put(skillIds.computeIfAbsent(skill, key -> UUID.randomUUID()), rating));
        List<SubscriptionCondition> conditions = testCase.conditions().stream()
                .map(c -> new SubscriptionCondition(skillIds.computeIfAbsent(c.skill(), key -> UUID.randomUUID()), c.minRating()))
                .toList();

        Subscription subscription = new Subscription(null, "user", "a@example.com", conditions, null);

        assertThat(subscription.isMetBy(ratings)).isEqualTo(testCase.meets());
    }

    static List<ConditionCases> sharedCases() {
        return ConditionCases.load();
    }
}
