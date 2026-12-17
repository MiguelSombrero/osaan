package com.github.miguelsombrero.osaan.competence_matching_service.api.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

@Schema(description = "Payload for creating a subscription")
public record CreateSubscriptionRequest(
        @Schema(description = "What a person must meet to match: one to five conditions on different skills")
        @NotNull @Size(min = 1, max = 5)
        List<@NotNull @Valid ConditionRequest> conditions
) {
}
