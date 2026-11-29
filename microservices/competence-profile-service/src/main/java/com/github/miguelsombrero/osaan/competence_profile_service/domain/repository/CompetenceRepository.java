package com.github.miguelsombrero.osaan.competence_profile_service.domain.repository;

import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.Competence;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CompetenceRepository {

    List<Competence> saveAll(List<Competence> competences);

    Competence save(Competence competence);

    void delete(Competence competence);

    void deleteBySkillId(UUID skillId);

    Optional<Competence> findById(UUID id);

    List<Competence> findByEmployeeId(UUID employeeId);

    Optional<Competence> findByEmployeeIdAndSkillId(UUID employeeId, UUID skillId);

    List<Competence> findBySkillId(UUID skillId);

    List<Competence> findBySkillIdAndRatingGreaterThanEqual(UUID skillId, int rating);
}
