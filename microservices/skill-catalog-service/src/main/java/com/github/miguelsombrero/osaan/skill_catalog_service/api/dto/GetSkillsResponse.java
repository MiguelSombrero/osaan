package com.github.miguelsombrero.osaan.skill_catalog_service.api.dto;

import io.swagger.v3.oas.annotations.media.ArraySchema;
import io.swagger.v3.oas.annotations.media.Schema;

import java.util.List;

@Schema(description = "Paginated response containing skills and pagination metadata", name = "GetSkillsResponse")
public record GetSkillsResponse(
        @ArraySchema(arraySchema = @Schema(requiredMode = Schema.RequiredMode.REQUIRED),
                schema = @Schema(implementation = SkillDto.class, description = "List of skills"), minItems = 0)
        List<SkillDto> skills,

        @Schema(description = "Current page number (zero-based)", example = "0", requiredMode = Schema.RequiredMode.REQUIRED)
        int page,

        @Schema(description = "Number of items per page", example = "20", requiredMode = Schema.RequiredMode.REQUIRED)
        int size,

        @Schema(description = "Total number of items", example = "100", requiredMode = Schema.RequiredMode.REQUIRED)
        long totalElements,

        @Schema(description = "Total number of pages", example = "5", requiredMode = Schema.RequiredMode.REQUIRED)
        int totalPages,

        @Schema(description = "Whether this is the first page", example = "true", requiredMode = Schema.RequiredMode.REQUIRED)
        boolean first,

        @Schema(description = "Whether this is the last page", example = "false", requiredMode = Schema.RequiredMode.REQUIRED)
        boolean last
) {
}
