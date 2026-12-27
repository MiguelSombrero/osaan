package com.github.miguelsombrero.osaan.competence_profile_service.api.dto;

import io.swagger.v3.oas.annotations.media.Schema;

import java.util.UUID;

public record CompetenceDetailResponse(
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) UUID id,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String skillName,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) int rating) {
}
