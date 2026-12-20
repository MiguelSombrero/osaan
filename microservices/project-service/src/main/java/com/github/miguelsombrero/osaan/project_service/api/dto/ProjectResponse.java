package com.github.miguelsombrero.osaan.project_service.api.dto;

import com.github.miguelsombrero.osaan.project_service.domain.Project;
import io.swagger.v3.oas.annotations.media.Schema;

import java.util.UUID;

public record ProjectResponse(
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) UUID id,
        @Schema(minLength = 1, maxLength = 100, requiredMode = Schema.RequiredMode.REQUIRED) String name,
        @Schema(maxLength = 500, types = {"string", "null"}) String description) {

    public static ProjectResponse from(Project project) {
        return new ProjectResponse(project.id(), project.details().name(), project.details().description());
    }
}
