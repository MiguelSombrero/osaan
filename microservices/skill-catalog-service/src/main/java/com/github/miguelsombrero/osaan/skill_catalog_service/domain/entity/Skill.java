package com.github.miguelsombrero.osaan.skill_catalog_service.domain.entity;

import com.github.miguelsombrero.osaan.skill_catalog_service.domain.valueobject.SkillName;
import com.github.miguelsombrero.osaan.skill_catalog_service.domain.valueobject.SkillSource;

import java.util.UUID;

/**
 * Domain entity representing a skill in the catalog.
 * Use {@link #create(String)} or {@link #addedByUser(String)} for creating new skills.
 * When loading from persistence, use the record constructor directly; the name is assumed to already be normalized.
 */
public record Skill(UUID id, String name, SkillSource source, Boolean approved) {

    public static final int MAX_WAITING_PER_PERSON = 20;

    // Valkey can hold an entry written before these fields existed: that skill was an admin's, and approved
    public Skill {
        source = source == null ? SkillSource.ADMIN : source;
        approved = approved == null || approved;
    }

    /**
     * Factory for a skill an admin adds. Validates and normalizes the name.
     *
     * @param name the raw skill name (will be trimmed and lowercased)
     * @return new approved Skill with id=null, ready for persistence
     */
    public static Skill create(String name) {
        return new Skill(null, SkillName.of(name).value(), SkillSource.ADMIN, true);
    }

    /** A skill a user adds, which waits for an admin's approval. */
    public static Skill addedByUser(String name) {
        return new Skill(null, SkillName.of(name).value(), SkillSource.USER, false);
    }
}
