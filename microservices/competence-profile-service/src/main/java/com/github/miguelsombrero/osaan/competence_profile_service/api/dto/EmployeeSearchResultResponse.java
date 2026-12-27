package com.github.miguelsombrero.osaan.competence_profile_service.api.dto;

import io.swagger.v3.oas.annotations.media.Schema;

import java.util.List;
import java.util.UUID;

public record EmployeeSearchResultResponse(
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) UUID id,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String firstName,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String lastName,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String email,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) int score,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) List<RatedSkill> skills
) {
        public record RatedSkill(
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) UUID skillId,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String skillName,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) int rating) {
    }
}
