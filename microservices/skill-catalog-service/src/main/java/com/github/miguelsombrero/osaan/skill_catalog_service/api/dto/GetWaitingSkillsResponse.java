package com.github.miguelsombrero.osaan.skill_catalog_service.api.dto;

import io.swagger.v3.oas.annotations.media.ArraySchema;
import io.swagger.v3.oas.annotations.media.Schema;

import java.util.List;

@Schema(description = "A page of the skills waiting for a decision", name = "GetWaitingSkillsResponse")
public record GetWaitingSkillsResponse(
        @ArraySchema(schema = @Schema(implementation = WaitingSkillDto.class), minItems = 0)
        List<WaitingSkillDto> skills,

        @Schema(description = "Current page number (zero-based)", example = "0")
        int page,

        @Schema(description = "Number of items per page", example = "20")
        int size,

        @Schema(description = "Total number of items", example = "3")
        long totalElements,

        @Schema(description = "Total number of pages", example = "1")
        int totalPages,

        @Schema(description = "Whether this is the first page", example = "true")
        boolean first,

        @Schema(description = "Whether this is the last page", example = "true")
        boolean last
) {
}
