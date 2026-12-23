package com.github.miguelsombrero.osaan.competence_profile_service.application.port;

import com.github.miguelsombrero.osaan.competence_profile_service.application.model.CompetenceProfile;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.Competence;
import com.github.miguelsombrero.osaan.core.security.AuthenticatedUser;

import java.util.List;
import java.util.UUID;

public interface ManageOwnProfilePort {

    CompetenceProfile getProfile(AuthenticatedUser user);

    List<Competence> saveCompetences(AuthenticatedUser user, List<Competence> competences);

    Competence updateCompetenceRating(AuthenticatedUser user, UUID competenceId, int rating);

    void deleteCompetence(AuthenticatedUser user, UUID competenceId);

    void removeCompetencesOfSkill(UUID skillId);
}
