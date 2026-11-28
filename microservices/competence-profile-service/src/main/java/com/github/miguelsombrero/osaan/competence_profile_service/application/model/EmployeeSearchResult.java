package com.github.miguelsombrero.osaan.competence_profile_service.application.model;

import java.util.List;
import java.util.UUID;

public record EmployeeSearchResult(
        UUID id,
        String firstName,
        String lastName,
        String email,
        List<MatchedSkill> matchedSkills
) {
    public record MatchedSkill(UUID skillId, String skillName, int rating) {}
}
