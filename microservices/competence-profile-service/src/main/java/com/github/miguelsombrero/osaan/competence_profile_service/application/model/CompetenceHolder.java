package com.github.miguelsombrero.osaan.competence_profile_service.application.model;

import java.util.List;
import java.util.UUID;

/** A person's ratings that meet at least one of the conditions asked about. */
public record CompetenceHolder(UUID employeeId, List<Rating> ratings) {
    public record Rating(UUID skillId, int rating) {}
}
