package com.github.miguelsombrero.osaan.core.event;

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

    @com.fasterxml.jackson.annotation.JsonCreator
    public static CompetenceRatedEvent read(
            @com.fasterxml.jackson.annotation.JsonProperty("eventId") UUID eventId,
            @com.fasterxml.jackson.annotation.JsonProperty("ratedAt") Instant ratedAt,
            @com.fasterxml.jackson.annotation.JsonProperty("employeeId") UUID employeeId,
            @com.fasterxml.jackson.annotation.JsonProperty("firstName") String firstName,
            @com.fasterxml.jackson.annotation.JsonProperty("lastName") String lastName,
            @com.fasterxml.jackson.annotation.JsonProperty("email") String email,
            @com.fasterxml.jackson.annotation.JsonProperty("changes") List<Change> changes,
            @com.fasterxml.jackson.annotation.JsonProperty("skills") List<RatedSkill> skills,
            @com.fasterxml.jackson.annotation.JsonProperty("skillId") UUID skillId,
            @com.fasterxml.jackson.annotation.JsonProperty("skillName") String skillName,
            @com.fasterxml.jackson.annotation.JsonProperty("previousRating") Integer previousRating,
            @com.fasterxml.jackson.annotation.JsonProperty("rating") int rating) {
        return new CompetenceRatedEvent(eventId, ratedAt, employeeId, firstName, lastName, email,
                changes == null ? List.of(new Change(skillId, previousRating)) : changes,
                skills == null ? List.of(new RatedSkill(skillId, skillName, rating)) : skills);
    }
}
