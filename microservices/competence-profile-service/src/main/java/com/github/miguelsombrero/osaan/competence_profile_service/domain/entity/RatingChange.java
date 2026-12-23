package com.github.miguelsombrero.osaan.competence_profile_service.domain.entity;

import java.time.Instant;
import java.util.UUID;

/** A competence's rating as recorded on one day; the time is null for one rated before times were kept. */
public record RatingChange(UUID competenceId, int rating, Instant ratedAt) {
}
