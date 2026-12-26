package com.github.miguelsombrero.osaan.competence_profile_service.infrastructure.persistence.repository;

import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.RatedCompetence;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.RatingChange;
import com.github.miguelsombrero.osaan.competence_profile_service.infrastructure.persistence.entity.CompetenceEntity;
import org.springframework.data.jdbc.repository.query.Modifying;
import org.springframework.data.jdbc.repository.query.Query;
import org.springframework.data.repository.ListCrudRepository;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

interface CompetenceJdbcRepository extends ListCrudRepository<CompetenceEntity, UUID> {
    List<CompetenceEntity> findByEmployeeIdIn(List<UUID> employeeIds);

    List<CompetenceEntity> findByEmployeeId(UUID employeeId);

    Optional<CompetenceEntity> findByEmployeeIdAndSkillId(UUID employeeId, UUID skillId);

    // A deletion can race the update without taking the employee advisory lock.
    @Query("SELECT * FROM competences WHERE employee_id = :employeeId ORDER BY id FOR UPDATE")
    List<CompetenceEntity> lockByEmployeeId(@Param("employeeId") UUID employeeId);

    void deleteBySkillId(UUID skillId);

    /** The two arrays are the conditions side by side: the skill of each and its minimum rating. */
    @Query("""
            SELECT * FROM competences WHERE employee_id IN (
                SELECT c.employee_id FROM competences c
                JOIN unnest(:skillIds, :minRatings) AS wanted(skill_id, min_rating)
                  ON c.skill_id = wanted.skill_id AND c.rating >= wanted.min_rating
                GROUP BY c.employee_id
                HAVING count(*) = :conditionCount)""")
    List<CompetenceEntity> findOfEmployeesMeeting(
            @Param("skillIds") UUID[] skillIds, @Param("minRatings") Integer[] minRatings,
            @Param("conditionCount") int conditionCount);

    @Query("""
            SELECT c.* FROM competences c
            JOIN unnest(:skillIds, :minRatings) AS wanted(skill_id, min_rating)
              ON c.skill_id = wanted.skill_id AND c.rating >= wanted.min_rating""")
    List<CompetenceEntity> findMeetingAny(@Param("skillIds") UUID[] skillIds, @Param("minRatings") Integer[] minRatings);

    @Query("""
            SELECT employee_id, skill_id, rating, rated_at FROM competences
            WHERE rated_at IS NOT NULL AND employee_id IS DISTINCT FROM :excludedEmployeeId
            ORDER BY rated_at DESC, id
            LIMIT :limit""")
    List<RatedCompetence> findLatestRated(@Param("excludedEmployeeId") UUID excludedEmployeeId, @Param("limit") int limit);

    @Query("""
            SELECT h.competence_id, h.rating, h.rated_at FROM competence_rating_history h
            JOIN competences c ON c.id = h.competence_id
            WHERE c.employee_id = :employeeId
            ORDER BY h.competence_id, h.rated_at NULLS FIRST""")
    List<RatingChange> findRatingChanges(@Param("employeeId") UUID employeeId);

    /** Saves the employee's competence in a skill whether or not another request has saved it first. */
    @Modifying
    @Query("""
            INSERT INTO competences (employee_id, skill_id, rating) VALUES (:employeeId, :skillId, :rating)
            ON CONFLICT (employee_id, skill_id) DO UPDATE SET rating = EXCLUDED.rating""")
    void upsert(@Param("employeeId") UUID employeeId, @Param("skillId") UUID skillId, @Param("rating") int rating);
}
