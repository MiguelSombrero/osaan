package com.github.miguelsombrero.osaan.project_service.api.dto;

import io.swagger.v3.oas.annotations.media.Schema;

import java.util.UUID;

public record DemandCompetenceResponse(
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) UUID skillId,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String skillName,
        @Schema(minimum = "1", maximum = "5", requiredMode = Schema.RequiredMode.REQUIRED) int minimumRating) {
}
