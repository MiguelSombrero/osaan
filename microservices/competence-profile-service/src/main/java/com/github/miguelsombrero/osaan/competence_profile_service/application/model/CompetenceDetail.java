package com.github.miguelsombrero.osaan.competence_profile_service.application.model;

import java.util.UUID;

public record CompetenceDetail(
        UUID id,
        String skillName,
        int rating
) {
}
