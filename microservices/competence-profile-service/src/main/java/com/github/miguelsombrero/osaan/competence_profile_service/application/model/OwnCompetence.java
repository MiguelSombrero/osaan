package com.github.miguelsombrero.osaan.competence_profile_service.application.model;

import java.util.UUID;

/** A competence on the user's own profile, which also says whether its skill still waits for approval. */
public record OwnCompetence(
        UUID id,
        String skillName,
        int rating,
        boolean approved
) {
}
