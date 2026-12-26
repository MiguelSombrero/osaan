package com.github.miguelsombrero.osaan.competence_profile_service.domain.repository;

import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.Competence;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.RatedCompetence;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.RatingChange;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.SkillCondition;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;

public interface CompetenceRepository {

    /** Run the write against the employee's current ratings in one transaction, excluding other rating changes. */
    <T> T withRatingsLocked(UUID employeeId, Function<List<Competence>, T> write);

    List<Competence> saveAll(List<Competence> competences);

    Competence save(Competence competence);

    void delete(Competence competence);

    void deleteBySkillId(UUID skillId);

    Optional<Competence> findById(UUID id);

    List<Competence> findByEmployeeIdIn(List<UUID> employeeIds);

    List<Competence> findByEmployeeId(UUID employeeId);

    Optional<Competence> findByEmployeeIdAndSkillId(UUID employeeId, UUID skillId);

    /**
     * Every competence of each person who meets all the conditions: a rating in each condition's skill of
     * at least its minimum. A person who meets some but not all is left out.
     */
    List<Competence> findOfEmployeesMeeting(List<SkillCondition> conditions);

    /** The competences that meet any of the conditions: a rating in its skill of at least its minimum. */
    List<Competence> findMeetingAny(List<SkillCondition> conditions);

    /** Newest first, without the excluded employee's; a null excludes nobody. Ratings with no time are left out. */
    List<RatedCompetence> findLatestRated(UUID excludedEmployeeId, int limit);

    /** What is recorded of each of the employee's competences, oldest first within a competence. */
    List<RatingChange> findRatingChanges(UUID employeeId);
}
