package com.github.miguelsombrero.osaan.competence_profile_service.api.dto;

import io.swagger.v3.oas.annotations.media.Schema;

import java.util.List;
import java.util.UUID;

@Schema(name = "CompetenceProfile")
public record ProfileResponse(
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) ProfileEmployee employee,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) List<ProfileSkill> competences) {
    public record ProfileSkill(
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) UUID id,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String skillName,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) int rating,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) boolean approved) {
    }

    public record ProfileEmployee(
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) UUID id,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String firstName,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String lastName,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String email) {
    }
}
