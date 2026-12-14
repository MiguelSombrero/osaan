package com.github.miguelsombrero.osaan.competence_profile_service.application.model;

import java.time.Instant;
import java.util.UUID;

/** A colleague's rating as every signed-in user may see it: by name, without the email. */
public record RecentRating(
        UUID employeeId,
        String firstName,
        String lastName,
        UUID skillId,
        String skillName,
        int rating,
        Instant ratedAt) {
}
