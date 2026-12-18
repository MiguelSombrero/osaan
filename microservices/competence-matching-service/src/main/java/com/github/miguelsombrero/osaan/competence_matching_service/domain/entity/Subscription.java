package com.github.miguelsombrero.osaan.competence_matching_service.domain.entity;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class Subscription {
    private UUID id;
    private String userId;
    private String email;
    private List<SubscriptionCondition> conditions;
    private Instant createdAt;

    /** True when the person's ratings, by skill, reach the minimum of every condition. */
    public boolean isMetBy(Map<UUID, Integer> ratings) {
        return conditions.stream()
                .allMatch(c -> ratings.getOrDefault(c.skillId(), 0) >= c.minRating());
    }
}
