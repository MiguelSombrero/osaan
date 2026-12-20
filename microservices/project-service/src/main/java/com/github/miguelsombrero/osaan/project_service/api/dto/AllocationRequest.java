package com.github.miguelsombrero.osaan.project_service.api.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;

public record AllocationRequest(
        @NotNull @Schema(implementation = Integer.class, minimum = "0", maximum = "100", multipleOf = 10,
                description = "Percent of the person's time, in steps of ten") BigDecimal allocation) {
}
