package com.github.miguelsombrero.osaan.competence_matching_service.application.model;

import com.github.miguelsombrero.osaan.competence_matching_service.domain.entity.Subscription;

/**
 * A subscription with the name its skill has in the catalog now.
 */
public record SubscriptionDetail(Subscription subscription, String skillName) {
}
