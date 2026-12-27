package com.github.miguelsombrero.osaan.skill_catalog_service.api.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CreateSkillRequest(
        @NotBlank @Size(max = 50)
        @Schema(description = "Name of the skill", example = "Java") String name) {
}
