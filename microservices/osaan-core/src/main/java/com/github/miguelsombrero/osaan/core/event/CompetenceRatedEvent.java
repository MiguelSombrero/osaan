package com.github.miguelsombrero.osaan.core.event;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** One save with its final skills and the ratings needed to reconstruct the previous profile. */
public record CompetenceRatedEvent(
        UUID eventId,
        Instant ratedAt,
        UUID employeeId,
        String firstName,
        String lastName,
        String email,
        List<Change> changes,
        List<RatedSkill> skills) {

    /** A null previous rating means the employee added this skill. */
    public record Change(UUID skillId, Integer previousRating) {
    }

    public record RatedSkill(UUID skillId, String skillName, int rating) {
    }

    @JsonCreator
    public static CompetenceRatedEvent read(
            @JsonProperty("eventId") UUID eventId,
            @JsonProperty("ratedAt") Instant ratedAt,
            @JsonProperty("employeeId") UUID employeeId,
            @JsonProperty("firstName") String firstName,
            @JsonProperty("lastName") String lastName,
            @JsonProperty("email") String email,
            @JsonProperty("changes") List<Change> changes,
            @JsonProperty("skills") List<RatedSkill> skills,
            @JsonProperty("skillId") UUID skillId,
            @JsonProperty("skillName") String skillName,
            @JsonProperty("previousRating") Integer previousRating,
            @JsonProperty("rating") int rating) {
        return new CompetenceRatedEvent(eventId, ratedAt, employeeId, firstName, lastName, email,
                changes == null ? List.of(new Change(skillId, previousRating)) : changes,
                skills == null ? List.of(new RatedSkill(skillId, skillName, rating)) : skills);
    }
}
