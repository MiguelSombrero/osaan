package com.github.miguelsombrero.osaan.competence_profile_service.api.dto;

import io.swagger.v3.oas.annotations.media.Schema;

import java.util.List;
import java.util.UUID;

public record EmployeeCompetencesResponse(
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) UUID employeeId,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) List<CompetenceDetailResponse> competences) {
}
