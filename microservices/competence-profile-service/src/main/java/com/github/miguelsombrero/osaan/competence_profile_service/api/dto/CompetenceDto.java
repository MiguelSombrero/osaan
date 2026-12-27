package com.github.miguelsombrero.osaan.competence_profile_service.api.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

import java.util.UUID;

@Schema(name = "Competence")
public record CompetenceDto(
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) UUID id,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) UUID employeeId,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) @NotNull UUID skillId,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) @Min(1) @Max(5) int rating) {
}
