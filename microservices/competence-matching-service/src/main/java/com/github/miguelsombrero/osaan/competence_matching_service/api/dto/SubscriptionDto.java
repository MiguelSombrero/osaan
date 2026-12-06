package com.github.miguelsombrero.osaan.competence_matching_service.api.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.util.UUID;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Schema(description = "Subscription to a skill and rating threshold for matching notifications")
public class SubscriptionDto {
    @Schema(description = "Unique subscription identifier", example = "c4a6f97b-2d51-49c7-8a7e-5f2d9a1e34b8")
    private UUID id;
    @Schema(description = "Keycloak subject (sub) of the owning user")
    private String userId;
    @Schema(description = "Email address for notifications, as the owner's token last carried it", example = "anna.korhonen@example.com")
    private String email;
    @Schema(description = "Id of the catalog skill the subscription watches", example = "e8b2d4f6-1a3c-4d5e-9f70-2c4a6b8d0e12")
    private UUID skillId;
    @Schema(description = "The skill's current name in the catalog", example = "Java")
    private String skillName;
    @Schema(description = "Minimum competence rating (integer)", example = "3")
    private int rating;
    @Schema(description = "Creation timestamp (UTC)")
    private Instant createdAt;
}
