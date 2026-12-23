package com.github.miguelsombrero.osaan.competence_profile_service.api.dto;

import io.swagger.v3.oas.annotations.media.Schema;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Schema(name = "RatingHistory")
public record RatingHistoryDto(UUID competenceId, List<Entry> ratings) {

    @Schema(name = "RatingHistoryEntry")
    public record Entry(
            int rating,
            @Schema(types = {"string", "null"}, format = "date-time",
                    description = "Null for a rating set before times were kept") Instant ratedAt) {
    }
}
