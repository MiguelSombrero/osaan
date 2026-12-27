package com.github.miguelsombrero.osaan.competence_matching_service.api.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.UUID;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Schema(description = "A condition of a subscription: a catalog skill and the lowest rating that meets it")
public class ConditionDto {
    @Schema(description = "Id of the catalog skill", example = "e8b2d4f6-1a3c-4d5e-9f70-2c4a6b8d0e12", requiredMode = Schema.RequiredMode.REQUIRED)
    private UUID skillId;
    @Schema(description = "The skill's current name in the catalog", example = "Java", requiredMode = Schema.RequiredMode.REQUIRED)
    private String skillName;
    @Schema(description = "Minimum competence rating (integer)", example = "3", requiredMode = Schema.RequiredMode.REQUIRED)
    private int minRating;
}
