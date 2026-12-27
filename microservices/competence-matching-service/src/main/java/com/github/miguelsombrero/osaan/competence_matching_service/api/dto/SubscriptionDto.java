package com.github.miguelsombrero.osaan.competence_matching_service.api.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Schema(description = "Subscription to a search for people who meet all its conditions, for matching notifications")
public class SubscriptionDto {
    @Schema(description = "Unique subscription identifier", example = "c4a6f97b-2d51-49c7-8a7e-5f2d9a1e34b8", requiredMode = Schema.RequiredMode.REQUIRED)
    private UUID id;
    @Schema(description = "Keycloak subject (sub) of the owning user", requiredMode = Schema.RequiredMode.REQUIRED)
    private String userId;
    @Schema(description = "Email address for notifications, as the owner's token last carried it", example = "anna.korhonen@example.com", requiredMode = Schema.RequiredMode.REQUIRED)
    private String email;
    @Schema(description = "The conditions a person must all meet, in the order they were made", requiredMode = Schema.RequiredMode.REQUIRED)
    private List<ConditionDto> conditions;
    @Schema(description = "Creation timestamp (UTC)", requiredMode = Schema.RequiredMode.REQUIRED)
    private Instant createdAt;
}
