package com.github.miguelsombrero.osaan.competence_profile_service.infrastructure.persistence.repository;

import com.github.miguelsombrero.osaan.competence_profile_service.infrastructure.persistence.entity.CompetenceEntity;
import org.springframework.data.repository.ListCrudRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

interface CompetenceJdbcRepository extends ListCrudRepository<CompetenceEntity, UUID> {
    List<CompetenceEntity> findByEmployeeId(UUID employeeId);

    Optional<CompetenceEntity> findByEmployeeIdAndSkillId(UUID employeeId, UUID skillId);

    List<CompetenceEntity> findBySkillId(UUID skillId);

    void deleteBySkillId(UUID skillId);

    List<CompetenceEntity> findBySkillIdAndRatingGreaterThanEqual(UUID skillId, int rating);
}
