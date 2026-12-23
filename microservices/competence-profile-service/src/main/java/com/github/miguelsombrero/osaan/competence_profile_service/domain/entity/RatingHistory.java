package com.github.miguelsombrero.osaan.competence_profile_service.domain.entity;

import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** How one competence's rating has changed, oldest first. */
public record RatingHistory(UUID competenceId, List<Rating> ratings) {

    public record Rating(int rating, Instant ratedAt) {
    }

    /**
     * The histories of the changes, which are oldest first within a competence. A day that ended at the level
     * before it is not a change and is left out.
     */
    public static List<RatingHistory> of(List<RatingChange> changes) {
        Map<UUID, List<Rating>> byCompetence = new LinkedHashMap<>();
        for (RatingChange change : changes) {
            List<Rating> ratings = byCompetence.computeIfAbsent(change.competenceId(), id -> new ArrayList<>());
            if (ratings.isEmpty() || ratings.getLast().rating() != change.rating()) {
                ratings.add(new Rating(change.rating(), change.ratedAt()));
            }
        }
        return byCompetence.entrySet().stream()
                .map(entry -> new RatingHistory(entry.getKey(), List.copyOf(entry.getValue())))
                .toList();
    }
}
