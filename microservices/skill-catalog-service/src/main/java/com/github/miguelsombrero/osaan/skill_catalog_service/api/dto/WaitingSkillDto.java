package com.github.miguelsombrero.osaan.skill_catalog_service.api.dto;

import com.github.miguelsombrero.osaan.skill_catalog_service.domain.valueobject.SkillSource;
import io.swagger.v3.oas.annotations.media.Schema;

import java.time.Instant;
import java.util.UUID;

@Schema(description = "A skill waiting for an admin's decision", name = "WaitingSkillDto")
public record WaitingSkillDto(
        @Schema(description = "Unique identifier of the skill", example = "3fa85f64-5717-4562-b3fc-2c963f66afa6", requiredMode = Schema.RequiredMode.REQUIRED)
        UUID id,

        @Schema(description = "Name of the skill", example = "rust", requiredMode = Schema.RequiredMode.REQUIRED)
        String name,

        @Schema(description = "Who added the skill", example = "USER", requiredMode = Schema.RequiredMode.REQUIRED)
        SkillSource source,

        @Schema(description = "False, as the skill waits", example = "false", requiredMode = Schema.RequiredMode.REQUIRED)
        Boolean approved,

        @Schema(description = "When the skill was added", example = "2026-12-02T10:15:30Z", types = {"string", "null"}, format = "date-time")
        Instant addedAt
) {
}
