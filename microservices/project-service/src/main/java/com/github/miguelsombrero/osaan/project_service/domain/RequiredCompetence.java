package com.github.miguelsombrero.osaan.project_service.domain;

import java.math.BigDecimal;
import java.util.UUID;

/** A skill of the catalog and the lowest rating that meets it. */
public record RequiredCompetence(UUID skillId, int minimumRating) {

    public RequiredCompetence {
        if (minimumRating < 1 || minimumRating > 5) {
            throw new InvalidRatingException();
        }
    }

    public static RequiredCompetence of(UUID skillId, BigDecimal minimumRating) {
        try {
            return new RequiredCompetence(skillId, minimumRating.intValueExact());
        } catch (ArithmeticException notAWholeNumber) {
            throw new InvalidRatingException();
        }
    }
}
