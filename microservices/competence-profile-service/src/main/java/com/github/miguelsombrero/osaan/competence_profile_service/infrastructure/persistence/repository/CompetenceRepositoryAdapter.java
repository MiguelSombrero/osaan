package com.github.miguelsombrero.osaan.competence_profile_service.infrastructure.persistence.repository;

import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.Competence;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.RatedCompetence;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.RatingChange;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.SkillCondition;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.repository.CompetenceRepository;
import com.github.miguelsombrero.osaan.competence_profile_service.infrastructure.persistence.entity.CompetenceEntity;
import com.github.miguelsombrero.osaan.competence_profile_service.infrastructure.persistence.mapper.DomainEntityCompetenceMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;

@Repository
@RequiredArgsConstructor
class CompetenceRepositoryAdapter implements CompetenceRepository {

    private final CompetenceJdbcRepository repository;
    private final DomainEntityCompetenceMapper mapper;

    private final JdbcClient jdbc;

    @Override
    @Transactional
    public <T> T withRatingsLocked(UUID employeeId, Function<List<Competence>, T> write) {
        // Even an empty profile needs a lock. Read in a separate statement to see the last holder's commit.
        jdbc.sql("SELECT pg_advisory_xact_lock(hashtextextended(:key, 0))")
                .param("key", "ratings:" + employeeId)
                .query((row, index) -> 1).list();
        return write.apply(toDomain(repository.lockByEmployeeId(employeeId)));
    }

    /** One competence per employee and skill: a pair that is already saved, whoever saved it, gets the new rating. */
    @Override
    @Transactional
    public List<Competence> saveAll(List<Competence> competences) {
        competences.forEach(c -> repository.upsert(c.getEmployeeId(), c.getSkillId(), c.getRating()));
        return competences.stream()
                .map(c -> repository.findByEmployeeIdAndSkillId(c.getEmployeeId(), c.getSkillId()).orElseThrow())
                .map(mapper::toDomain)
                .toList();
    }

    @Override
    public Competence save(Competence competence) {
        return mapper.toDomain(repository.save(mapper.toEntity(competence)));
    }

    @Override
    public void delete(Competence competence) {
        repository.delete(mapper.toEntity(competence));
    }

    @Override
    public void deleteBySkillId(UUID skillId) {
        repository.deleteBySkillId(skillId);
    }

    @Override
    public Optional<Competence> findById(UUID id) {
        return repository.findById(id).map(mapper::toDomain);
    }

    @Override
    public List<Competence> findByEmployeeId(UUID employeeId) {
        return toDomain(repository.findByEmployeeId(employeeId));
    }

    @Override
    public List<Competence> findByEmployeeIdIn(List<UUID> employeeIds) {
        return toDomain(repository.findByEmployeeIdIn(employeeIds));
    }

    @Override
    public Optional<Competence> findByEmployeeIdAndSkillId(UUID employeeId, UUID skillId) {
        return repository.findByEmployeeIdAndSkillId(employeeId, skillId).map(mapper::toDomain);
    }

    @Override
    public List<Competence> findOfEmployeesMeeting(List<SkillCondition> conditions) {
        UUID[] skillIds = conditions.stream().map(SkillCondition::skillId).toArray(UUID[]::new);
        Integer[] minRatings = conditions.stream().map(SkillCondition::minRating).toArray(Integer[]::new);
        return toDomain(repository.findOfEmployeesMeeting(skillIds, minRatings, conditions.size()));
    }

    @Override
    public List<Competence> findMeetingAny(List<SkillCondition> conditions) {
        UUID[] skillIds = conditions.stream().map(SkillCondition::skillId).toArray(UUID[]::new);
        Integer[] minRatings = conditions.stream().map(SkillCondition::minRating).toArray(Integer[]::new);
        return toDomain(repository.findMeetingAny(skillIds, minRatings));
    }

    @Override
    public List<RatedCompetence> findLatestRated(UUID excludedEmployeeId, int limit) {
        return repository.findLatestRated(excludedEmployeeId, limit);
    }

    @Override
    public List<RatingChange> findRatingChanges(UUID employeeId) {
        return repository.findRatingChanges(employeeId);
    }

    private List<Competence> toDomain(List<CompetenceEntity> entities) {
        return entities.stream().map(mapper::toDomain).toList();
    }
}
