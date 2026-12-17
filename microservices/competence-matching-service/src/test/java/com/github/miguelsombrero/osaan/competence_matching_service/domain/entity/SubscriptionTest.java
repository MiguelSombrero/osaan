package com.github.miguelsombrero.osaan.competence_matching_service.domain.entity;

import com.github.miguelsombrero.osaan.core.event.ConditionCases;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class SubscriptionTest {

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
