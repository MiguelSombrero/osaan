package com.github.miguelsombrero.osaan.project_service.api.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;

import java.util.UUID;

public record NarrowingRequest(
        @NotNull @Schema(description = "The member who was added, by their ID in employee-service") UUID employeeId) {
}
