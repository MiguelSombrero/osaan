package com.github.miguelsombrero.osaan.competence_profile_service.domain.entity;

import java.util.UUID;

/** One thing a search asks of a person: a rating in the catalogue skill of at least the minimum. */
public record SkillCondition(UUID skillId, int minRating) {

    public SkillCondition {
        if (minRating < 1 || minRating > 5) {
            throw new IllegalArgumentException("A minimum rating is from 1 to 5");
        }
    }
}
