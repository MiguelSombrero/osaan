package com.github.miguelsombrero.osaan.core.event;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * An employee's competence in a skill was added or its rating changed.
 *
 * @param eventId        identifies this event
 * @param ratedAt        when the competence was rated
 * @param employeeId     the employee who owns the competence
 * @param firstName      the employee's first name
 * @param lastName       the employee's last name
 * @param email          the email used for notifications about the employee
 * @param skillId        the skill's id in the catalog
 * @param skillName      the skill's name in the catalog
 * @param previousRating the rating before the change, or null for a new competence
 * @param rating         the rating after the change
 * @param skills         the employee's skills and ratings once this change is applied, and the changes of
 *                       the same request that came before it, but not those after it. So the request's last
 *                       change is the one whose list holds them all, whatever order the events are handled in
 */
public record CompetenceRatedEvent(
        UUID eventId,
        Instant ratedAt,
        UUID employeeId,
        String firstName,
        String lastName,
        String email,
        UUID skillId,
        String skillName,
        Integer previousRating,
        int rating,
        List<RatedSkill> skills) {

    /** A skill the employee has, with its name at the time of the change, so a reader needs no catalog call. */
    public record RatedSkill(UUID skillId, String skillName, int rating) {
    }

    // An event published before it carried the list: the one skill it names is all it can say
    public CompetenceRatedEvent {
        if (skills == null) {
            skills = List.of(new RatedSkill(skillId, skillName, rating));
        }
    }
}
