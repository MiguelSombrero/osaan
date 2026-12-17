package com.github.miguelsombrero.osaan.competence_profile_service.application.model;

import java.util.List;
import java.util.UUID;

/** A person who meets every condition of a search, with their score and their ten best skills. */
public record EmployeeSearchResult(
        UUID id,
        String firstName,
        String lastName,
        String email,
        int score,
        List<RatedSkill> skills
) {
    public record RatedSkill(UUID skillId, String skillName, int rating) {}
}
