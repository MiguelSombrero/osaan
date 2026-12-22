package com.github.miguelsombrero.osaan.competence_profile_service.application.port;

import com.github.miguelsombrero.osaan.competence_profile_service.application.model.CompetenceHolder;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.RecentRating;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.CompetenceProfile;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.EmployeeCompetences;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.EmployeeSearchResult;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.Competence;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.SkillCondition;
import com.github.miguelsombrero.osaan.core.security.AuthenticatedUser;

import java.util.List;
import java.util.UUID;

public interface ManageCompetencesPort {

    List<Competence> saveCompetences(AuthenticatedUser user, List<Competence> competences);

    CompetenceProfile getProfile(AuthenticatedUser user);

    List<EmployeeCompetences> getEmployeeCompetences(List<UUID> employeeIds);

    void deleteCompetence(AuthenticatedUser user, UUID competenceId);

    Competence updateCompetenceRating(AuthenticatedUser user, UUID competenceId, int rating);

    void removeCompetencesOfSkill(UUID skillId);

    /**
     * The people who meet every condition (one to five, each skill once, ratings 1 to 5), best score
     * first: the score is the sum of their ratings in the conditions' skills, equal scores by surname
     * and then first name. Throws IllegalArgumentException for conditions that break those rules.
     */
    List<EmployeeSearchResult> search(List<SkillCondition> conditions);

    /**
     * Everyone who meets at least one of the conditions, with the ratings that do, for conditions that search
     * would accept. A skill that is no longer in the catalog is not checked for: the caller does.
     */
    List<CompetenceHolder> holders(List<SkillCondition> conditions);

    /** The latest ratings of everyone but the caller, newest first. */
    List<RecentRating> getRecentRatings(AuthenticatedUser user);
}
