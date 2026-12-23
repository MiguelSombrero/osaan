package com.github.miguelsombrero.osaan.skill_catalog_service.api.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** A name only: who added a skill and whether it is approved are never the request's to say. */
public record AddSkillRequest(
        @NotBlank
        @Size(max = 50)
        @Schema(description = "Name of the skill", example = "Java", requiredMode = Schema.RequiredMode.REQUIRED)
        String name
) {
}
