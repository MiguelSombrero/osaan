package com.github.miguelsombrero.osaan.competence_profile_service.domain.entity;

import java.time.Instant;
import java.util.UUID;

/** A competence with the time its rating was last set. */
public record RatedCompetence(UUID employeeId, UUID skillId, int rating, Instant ratedAt) {
}
