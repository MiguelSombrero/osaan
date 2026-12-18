package com.github.miguelsombrero.osaan.competence_matching_service.domain.entity;

import java.util.UUID;

/** One thing a subscription asks of a person: a rating in the catalog skill of at least the minimum. */
public record SubscriptionCondition(UUID skillId, int minRating) {
}
