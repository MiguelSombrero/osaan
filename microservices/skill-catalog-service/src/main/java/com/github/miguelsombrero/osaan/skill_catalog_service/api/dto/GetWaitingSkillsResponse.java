package com.github.miguelsombrero.osaan.skill_catalog_service.api.dto;

import io.swagger.v3.oas.annotations.media.ArraySchema;
import io.swagger.v3.oas.annotations.media.Schema;

import java.util.List;

@Schema(description = "A page of the skills waiting for a decision", name = "GetWaitingSkillsResponse")
public record GetWaitingSkillsResponse(
        @ArraySchema(arraySchema = @Schema(requiredMode = Schema.RequiredMode.REQUIRED),
                schema = @Schema(implementation = WaitingSkillDto.class), minItems = 0)
        List<WaitingSkillDto> skills,

        @Schema(description = "Current page number (zero-based)", example = "0", requiredMode = Schema.RequiredMode.REQUIRED)
        int page,

        @Schema(description = "Number of items per page", example = "20", requiredMode = Schema.RequiredMode.REQUIRED)
        int size,

        @Schema(description = "Total number of items", example = "3", requiredMode = Schema.RequiredMode.REQUIRED)
        long totalElements,

        @Schema(description = "Total number of pages", example = "1", requiredMode = Schema.RequiredMode.REQUIRED)
        int totalPages,

        @Schema(description = "Whether this is the first page", example = "true", requiredMode = Schema.RequiredMode.REQUIRED)
        boolean first,

        @Schema(description = "Whether this is the last page", example = "true", requiredMode = Schema.RequiredMode.REQUIRED)
        boolean last
) {
}
