package com.github.miguelsombrero.osaan.skill_catalog_service.domain.repository;

import com.github.miguelsombrero.osaan.skill_catalog_service.domain.entity.Skill;
import com.github.miguelsombrero.osaan.skill_catalog_service.domain.entity.WaitingSkill;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SkillRepository {
    Optional<Skill> findById(UUID id);

    Page<Skill> findAll(Pageable pageable);

    Skill save(Skill skill);

    /**
     * Saves a new skill a user adds, noting who and when. Holds the limit for simultaneous adds by one person.
     *
     * @throws com.github.miguelsombrero.osaan.skill_catalog_service.domain.exception.SkillWaitingLimitException
     *         if {@code addedBy} already has {@code waitingLimit} skills waiting
     */
    Skill saveAdded(Skill skill, String addedBy, int waitingLimit);

    /** The skills waiting for a decision, oldest first; the page's sort is ignored. */
    Page<WaitingSkill> findWaiting(Pageable pageable);

    /**
     * Approves a skill that is still waiting, renaming it in the same write when {@code newName} is not null.
     *
     * @return the approved skill, or empty when no waiting skill has the ID
     */
    Optional<Skill> approveWaiting(UUID id, String newName);

    /** Deletes a skill only while it waits, and tells whether it did. */
    boolean deleteWaiting(UUID id);

    /** Read from the database, never from a cache. */
    boolean existsById(UUID id);

    Optional<Skill> findByNameIgnoreCase(String name);

    List<Skill> findByNameContainingIgnoreCase(String name, Pageable pageable);

    long countByNameContainingIgnoreCase(String name);

    /** The skills that exist among the IDs; an ID with no skill is left out. */
    List<Skill> findByIdIn(Collection<UUID> ids, Pageable pageable);

    long countByIdIn(Collection<UUID> ids);

    void deleteById(UUID id);
}
