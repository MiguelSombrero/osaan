package com.github.miguelsombrero.osaan.competence_profile_service.infrastructure.persistence.repository;

import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.RatedCompetence;
import com.github.miguelsombrero.osaan.competence_profile_service.infrastructure.persistence.entity.CompetenceEntity;
import org.springframework.data.jdbc.repository.query.Modifying;
import org.springframework.data.jdbc.repository.query.Query;
import org.springframework.data.repository.ListCrudRepository;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

interface CompetenceJdbcRepository extends ListCrudRepository<CompetenceEntity, UUID> {
    List<CompetenceEntity> findByEmployeeId(UUID employeeId);

    Optional<CompetenceEntity> findByEmployeeIdAndSkillId(UUID employeeId, UUID skillId);

    List<CompetenceEntity> findBySkillId(UUID skillId);

    void deleteBySkillId(UUID skillId);

    List<CompetenceEntity> findBySkillIdAndRatingGreaterThanEqual(UUID skillId, int rating);

    @Query("""
            SELECT employee_id, skill_id, rating, rated_at FROM competences
            WHERE rated_at IS NOT NULL AND employee_id IS DISTINCT FROM :excludedEmployeeId
            ORDER BY rated_at DESC, id
            LIMIT :limit""")
    List<RatedCompetence> findLatestRated(@Param("excludedEmployeeId") UUID excludedEmployeeId, @Param("limit") int limit);

    /** Saves the employee's competence in a skill whether or not another request has saved it first. */
    @Modifying
    @Query("""
            INSERT INTO competences (employee_id, skill_id, rating) VALUES (:employeeId, :skillId, :rating)
            ON CONFLICT (employee_id, skill_id) DO UPDATE SET rating = EXCLUDED.rating""")
    void upsert(@Param("employeeId") UUID employeeId, @Param("skillId") UUID skillId, @Param("rating") int rating);
}
