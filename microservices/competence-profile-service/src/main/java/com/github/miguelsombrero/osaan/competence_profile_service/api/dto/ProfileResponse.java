package com.github.miguelsombrero.osaan.competence_profile_service.api.dto;

import com.github.miguelsombrero.osaan.competence_profile_service.application.model.OwnCompetence;
import io.swagger.v3.oas.annotations.media.Schema;

import java.util.List;
import java.util.UUID;

@Schema(name = "CompetenceProfile")
public record ProfileResponse(ProfileEmployee employee, List<OwnCompetence> competences) {
    public record ProfileEmployee(UUID id, String firstName, String lastName, String email) {
    }
}
