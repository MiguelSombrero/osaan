package com.github.miguelsombrero.osaan.skill_catalog_service.application.port;

import com.github.miguelsombrero.osaan.skill_catalog_service.domain.entity.Skill;
import com.github.miguelsombrero.osaan.skill_catalog_service.domain.entity.WaitingSkill;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.List;
import java.util.UUID;

public interface ManageSkillsPort {

    /**
     * Adds an admin's skill, approved.
     *
     * @throws com.github.miguelsombrero.osaan.skill_catalog_service.domain.exception.SkillAwaitsReviewException
     *         if a user's skill of this name is waiting for a decision
     */
    Skill createSkill(String name);

    /**
     * Adds a user's skill, which waits for approval.
     *
     * @throws com.github.miguelsombrero.osaan.skill_catalog_service.domain.exception.SkillWaitingLimitException
     *         if the user has as many skills waiting as a person may
     */
    Skill addSkill(String name, String userId);

    Skill getSkill(UUID skillId);

    Skill getSkillByName(String name);

    Page<Skill> getSkills(String query, Pageable pageable);

    /** The skills that exist among the IDs; an ID with no skill is left out. */
    Page<Skill> getSkillsByIds(List<UUID> ids, Pageable pageable);

    void deleteSkill(UUID skillId);

    /** Oldest first; the page's sort is ignored. */
    Page<WaitingSkill> getWaitingSkills(Pageable pageable);

    /**
     * Approves a waiting skill, under {@code newName} when that is not null.
     *
     * @throws com.github.miguelsombrero.osaan.core.exception.ResourceNotFoundException if there is no such skill
     * @throws com.github.miguelsombrero.osaan.skill_catalog_service.domain.exception.SkillAlreadyApprovedException
     *         if the skill no longer waits
     */
    Skill approveSkill(UUID skillId, String newName, String adminId);

    /**
     * Deletes a waiting skill. A skill that is already gone succeeds, and publishes its deletion again.
     *
     * @throws com.github.miguelsombrero.osaan.skill_catalog_service.domain.exception.SkillAlreadyApprovedException
     *         if the skill is approved
     */
    void rejectSkill(UUID skillId, String adminId);
}
