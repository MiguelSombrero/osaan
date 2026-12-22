package com.github.miguelsombrero.osaan.project_service.api.dto;

import io.swagger.v3.oas.annotations.media.Schema;

import java.util.List;

public record TeamResponse(
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED, description = "In name order") List<TeamPersonResponse> people) {
}
