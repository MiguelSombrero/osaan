package com.github.miguelsombrero.osaan.project_service.api.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.util.UUID;

public record DemandCompetenceRequest(
        @NotNull @Schema(description = "The skill's ID in skill-catalog-service") UUID skillId,
        @NotNull @Schema(implementation = Integer.class, minimum = "1", maximum = "5") BigDecimal minimumRating) {
}
