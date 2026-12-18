package com.github.miguelsombrero.osaan.competence_matching_service.api.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

import java.util.UUID;

@Schema(description = "A catalog skill and the lowest rating that meets the condition")
public record ConditionRequest(
        @Schema(description = "Id of the catalog skill", example = "e8b2d4f6-1a3c-4d5e-9f70-2c4a6b8d0e12")
        @NotNull
        UUID skillId,

        @Schema(description = "Minimum competence rating (1-5)", example = "3")
        @Min(1) @Max(5)
        int minRating
) {
}
