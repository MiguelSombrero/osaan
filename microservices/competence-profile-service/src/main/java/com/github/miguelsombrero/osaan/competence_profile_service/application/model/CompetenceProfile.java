package com.github.miguelsombrero.osaan.competence_profile_service.application.model;

import java.util.List;

public record CompetenceProfile(
        Employee employee,
        List<CompetenceDetail> competences
) {
}
