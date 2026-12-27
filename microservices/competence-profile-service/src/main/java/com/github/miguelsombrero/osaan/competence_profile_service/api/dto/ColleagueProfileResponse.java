package com.github.miguelsombrero.osaan.competence_profile_service.api.dto;

import io.swagger.v3.oas.annotations.media.Schema;

import java.util.List;

public record ColleagueProfileResponse(
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String firstName,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String lastName,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String email,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) List<CompetenceDetailResponse> competences
) {
}
