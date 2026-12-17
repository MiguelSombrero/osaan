package com.github.miguelsombrero.osaan.competence_matching_service.application.model;

import com.github.miguelsombrero.osaan.competence_matching_service.domain.entity.Subscription;

import java.util.List;
import java.util.UUID;

/**
 * A subscription with the names its skills have in the catalog now.
 *
 * @param conditions the subscription's conditions, in order, each with its skill's name
 */
public record SubscriptionDetail(Subscription subscription, List<Condition> conditions) {

    public record Condition(UUID skillId, String skillName, int minRating) {
    }
}
