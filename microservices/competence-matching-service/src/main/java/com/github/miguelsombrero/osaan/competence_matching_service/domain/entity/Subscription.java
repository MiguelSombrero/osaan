package com.github.miguelsombrero.osaan.competence_matching_service.domain.entity;

import lombok.Value;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Value
public class Subscription {
    private static final int MAX_CONDITIONS = 5;

    UUID id;
    String userId;
    String email;
    List<SubscriptionCondition> conditions;
    Instant createdAt;

    public Subscription(UUID id, String userId, String email, List<SubscriptionCondition> conditions, Instant createdAt) {
        this.id = id;
        this.userId = userId;
        this.email = email;
        this.conditions = List.copyOf(conditions);
        this.createdAt = createdAt;
        validateConditions();
    }

    private void validateConditions() {
        if (conditions.isEmpty() || conditions.size() > MAX_CONDITIONS) {
            throw new IllegalArgumentException("A subscription has one to " + MAX_CONDITIONS + " conditions");
        }
        if (conditions.stream().map(SubscriptionCondition::skillId).distinct().count() < conditions.size()) {
            throw new IllegalArgumentException("A skill is listed twice");
        }
        if (conditions.stream().anyMatch(c -> c.minRating() < 1 || c.minRating() > 5)) {
            throw new IllegalArgumentException("A minimum rating is from 1 to 5");
        }
    }

    /** True when the person's ratings, by skill, reach the minimum of every condition. */
    public boolean isMetBy(Map<UUID, Integer> ratings) {
        return conditions.stream()
                .allMatch(c -> ratings.getOrDefault(c.skillId(), 0) >= c.minRating());
    }
}
