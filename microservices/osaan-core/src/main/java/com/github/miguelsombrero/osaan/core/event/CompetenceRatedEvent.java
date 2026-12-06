package com.github.miguelsombrero.osaan.core.event;

import java.time.Instant;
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
        int rating) {
}
