package com.github.miguelsombrero.osaan.skill_catalog_service.infrastructure.persistence.repository;

import com.github.miguelsombrero.osaan.skill_catalog_service.domain.repository.SkillRepository;
import com.github.miguelsombrero.osaan.skill_catalog_service.infrastructure.persistence.mapper.DomainEntitySkillMapper;
import com.github.miguelsombrero.osaan.skill_catalog_service.domain.entity.Skill;
import com.github.miguelsombrero.osaan.skill_catalog_service.domain.entity.WaitingSkill;
import com.github.miguelsombrero.osaan.skill_catalog_service.domain.exception.SkillWaitingLimitException;
import com.github.miguelsombrero.osaan.skill_catalog_service.domain.valueobject.SkillSource;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public class SkillRepositoryAdapter implements SkillRepository {

    private final PagingAndSortingSkillRepository repository;
    private final DomainEntitySkillMapper mapper;
    private final JdbcClient jdbc;

    public SkillRepositoryAdapter(
            PagingAndSortingSkillRepository repository, DomainEntitySkillMapper mapper, JdbcClient jdbc) {
        this.repository = repository;
        this.mapper = mapper;
        this.jdbc = jdbc;
    }

    @Override
    public Optional<Skill> findById(UUID id) {
        return repository.findById(id).map(mapper::entityToDomain);
    }

    @Override
    public Page<Skill> findAll(Pageable pageable) {
        return repository.findAll(pageable).map(mapper::entityToDomain);
    }

    @Override
    public Skill save(Skill skill) {
        return mapper.entityToDomain(repository.save(mapper.domainToEntity(skill)));
    }

    @Override
    @Transactional
    public Skill saveAdded(Skill skill, String addedBy, int waitingLimit) {
        // Held to the commit, so that one person's simultaneous adds are counted one after another
        jdbc.sql("SELECT pg_advisory_xact_lock(hashtextextended(:key, 0))")
                .param("key", "skill-added-by:" + addedBy)
                .query((rs, row) -> true)
                .single();
        int waiting = jdbc.sql("SELECT count(*) FROM skills WHERE added_by = :addedBy AND NOT approved")
                .param("addedBy", addedBy)
                .query(Integer.class)
                .single();
        if (waiting >= waitingLimit) {
            throw new SkillWaitingLimitException();
        }
        UUID id = jdbc.sql("""
                        INSERT INTO skills (name, source, approved, added_by, added_at)
                        VALUES (:name, :source, :approved, :addedBy, now())
                        RETURNING id""")
                .param("name", skill.name())
                .param("source", skill.source().name())
                .param("approved", skill.approved())
                .param("addedBy", addedBy)
                .query(UUID.class)
                .single();
        return new Skill(id, skill.name(), skill.source(), skill.approved());
    }

    @Override
    public Page<WaitingSkill> findWaiting(Pageable pageable) {
        List<WaitingSkill> waiting = jdbc.sql("""
                        SELECT id, name, source, approved, added_at FROM skills WHERE NOT approved
                        ORDER BY added_at, id LIMIT :limit OFFSET :offset""")
                .param("limit", pageable.getPageSize())
                .param("offset", pageable.getOffset())
                .query((rs, row) -> new WaitingSkill(toSkill(rs), instant(rs, "added_at")))
                .list();
        long total = jdbc.sql("SELECT count(*) FROM skills WHERE NOT approved").query(Long.class).single();
        return new PageImpl<>(waiting, pageable, total);
    }

    // The condition is in the write itself: a simultaneous decision waits for the row and then finds it no longer waiting
    @Override
    public Optional<Skill> approveWaiting(UUID id, String newName) {
        return jdbc.sql("""
                        UPDATE skills SET approved = TRUE, name = coalesce(:name, name)
                        WHERE id = :id AND NOT approved
                        RETURNING id, name, source, approved""")
                .param("name", newName, Types.VARCHAR)
                .param("id", id)
                .query((rs, row) -> toSkill(rs))
                .optional();
    }

    @Override
    public boolean deleteWaiting(UUID id) {
        return jdbc.sql("DELETE FROM skills WHERE id = :id AND NOT approved")
                .param("id", id)
                .update() > 0;
    }

    @Override
    public boolean existsById(UUID id) {
        return repository.existsById(id);
    }

    @Override
    public Optional<Skill> findByNameIgnoreCase(String name) {
        return repository.findByNameIgnoreCase(name).map(mapper::entityToDomain);
    }

    @Override
    public List<Skill> findByNameContainingIgnoreCase(String name, Pageable pageable) {
        return repository.findByNameContainingIgnoreCase(name, pageable).stream()
                .map(mapper::entityToDomain)
                .toList();
    }

    @Override
    public long countByNameContainingIgnoreCase(String name) {
        return repository.countByNameContainingIgnoreCase(name);
    }

    @Override
    public List<Skill> findByIdIn(Collection<UUID> ids, Pageable pageable) {
        return repository.findByIdIn(ids, pageable).stream()
                .map(mapper::entityToDomain)
                .toList();
    }

    @Override
    public long countByIdIn(Collection<UUID> ids) {
        return repository.countByIdIn(ids);
    }

    @Override
    public void deleteById(UUID id) {
        repository.deleteById(id);
    }

    private static Instant instant(ResultSet row, String column) throws SQLException {
        OffsetDateTime time = row.getObject(column, OffsetDateTime.class);
        return time == null ? null : time.toInstant();
    }

    private static Skill toSkill(ResultSet row) throws SQLException {
        return new Skill(row.getObject("id", UUID.class), row.getString("name"),
                SkillSource.valueOf(row.getString("source")), row.getBoolean("approved"));
    }
}
