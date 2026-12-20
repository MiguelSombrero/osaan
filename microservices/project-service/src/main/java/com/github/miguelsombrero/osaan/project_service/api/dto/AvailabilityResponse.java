package com.github.miguelsombrero.osaan.project_service.api.dto;

import com.github.miguelsombrero.osaan.project_service.application.Availability;
import io.swagger.v3.oas.annotations.media.Schema;

import java.util.UUID;

public record AvailabilityResponse(
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) UUID employeeId,
        @Schema(description = "Percent left of 100 over all projects", minimum = "0", maximum = "100",
                requiredMode = Schema.RequiredMode.REQUIRED) int free) {

    public static AvailabilityResponse from(Availability availability) {
        return new AvailabilityResponse(availability.employeeId(), availability.free());
    }
}
