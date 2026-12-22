package com.github.miguelsombrero.osaan.project_service.api.dto;

import io.swagger.v3.oas.annotations.media.Schema;

import java.util.List;
import java.util.UUID;

public record TeamPersonResponse(
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) UUID employeeId,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String firstName,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String lastName,
        @Schema(minimum = "0", maximum = "100", requiredMode = Schema.RequiredMode.REQUIRED,
                description = "The percentage of their time no allocation takes") int free,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED,
                description = "Their rating in each of the demand's competences they meet")
        List<TeamRatingResponse> competences) {
}
