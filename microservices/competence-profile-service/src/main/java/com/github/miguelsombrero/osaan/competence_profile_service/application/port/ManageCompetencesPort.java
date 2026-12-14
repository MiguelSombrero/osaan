package com.github.miguelsombrero.osaan.competence_profile_service.application.port;

import com.github.miguelsombrero.osaan.competence_profile_service.application.model.RecentRating;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.CompetenceProfile;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.EmployeeSearchResult;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.Competence;
import com.github.miguelsombrero.osaan.core.security.AuthenticatedUser;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ManageCompetencesPort {

    List<Competence> saveCompetences(AuthenticatedUser user, List<Competence> competences);

    CompetenceProfile getProfile(AuthenticatedUser user);

    void deleteCompetence(AuthenticatedUser user, UUID competenceId);

    Competence updateCompetenceRating(AuthenticatedUser user, UUID competenceId, int rating);

    void removeCompetencesOfSkill(UUID skillId);

    List<EmployeeSearchResult> searchBySkillAndRating(String skillName, Optional<Integer> minRating);

    /** The latest ratings of everyone but the caller, newest first. */
    List<RecentRating> getRecentRatings(AuthenticatedUser user);
}
