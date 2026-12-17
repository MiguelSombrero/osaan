package com.github.miguelsombrero.osaan.competence_matching_service.application.model;

import java.util.List;

/** A subscription a rating change newly met: each condition with the person's rating in it. */
public record MatchedSubscription(List<MetCondition> conditions) {

    public record MetCondition(String skillName, int minRating, int rating) {
    }
}
