package com.github.miguelsombrero.osaan.project_service.api.dto;

import com.github.miguelsombrero.osaan.project_service.domain.ProjectDetails;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;

public record ProjectRequest(
        @NotNull @Schema(description = "Trimmed to a project name of 1–100 characters") String name,
        @Schema(maxLength = 500, types = {"string", "null"}) String description) {

    public ProjectDetails details() {
        return new ProjectDetails(name, description);
    }
}
