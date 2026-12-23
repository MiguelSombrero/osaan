package com.github.miguelsombrero.osaan.skill_catalog_service.api.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record ApproveSkillRequest(
        @Size(max = 50)
        @Pattern(regexp = ".*\\S.*")
        @Schema(description = "New name for the skill. Leave out to keep the name it has", example = "Java")
        String name
) {
}
