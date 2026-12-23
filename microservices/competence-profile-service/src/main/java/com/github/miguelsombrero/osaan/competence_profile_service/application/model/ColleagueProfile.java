package com.github.miguelsombrero.osaan.competence_profile_service.application.model;

import java.util.List;

/** What any signed-in user may see of another employee: no id of theirs, no roles and no dates. */
public record ColleagueProfile(
        String firstName,
        String lastName,
        String email,
        List<CompetenceDetail> competences
) {
}
