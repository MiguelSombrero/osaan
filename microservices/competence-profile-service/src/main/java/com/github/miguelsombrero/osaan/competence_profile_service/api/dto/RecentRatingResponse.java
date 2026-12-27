package com.github.miguelsombrero.osaan.competence_profile_service.api.dto;

import io.swagger.v3.oas.annotations.media.Schema;

import java.time.Instant;
import java.util.UUID;

public record RecentRatingResponse(
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) UUID employeeId,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String firstName,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String lastName,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) UUID skillId,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String skillName,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) int rating,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) Instant ratedAt) {
}
