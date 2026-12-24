package com.github.miguelsombrero.osaan.skill_catalog_service.application.service;

import com.github.miguelsombrero.osaan.core.event.SkillDeletedEvent;
import com.github.miguelsombrero.osaan.core.exception.ResourceNotFoundException;
import com.github.miguelsombrero.osaan.skill_catalog_service.application.port.ManageSkillsPort;
import com.github.miguelsombrero.osaan.skill_catalog_service.application.port.SkillEventPublisher;
import com.github.miguelsombrero.osaan.skill_catalog_service.domain.entity.Skill;
import com.github.miguelsombrero.osaan.skill_catalog_service.domain.entity.WaitingSkill;
import com.github.miguelsombrero.osaan.skill_catalog_service.domain.exception.SkillAlreadyApprovedException;
import com.github.miguelsombrero.osaan.skill_catalog_service.domain.exception.SkillAwaitsReviewException;
import com.github.miguelsombrero.osaan.skill_catalog_service.domain.repository.SkillRepository;
import com.github.miguelsombrero.osaan.skill_catalog_service.domain.valueobject.SkillName;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.UUID;

@Slf4j
@Service
public class ManageSkillsService implements ManageSkillsPort {

    private final SkillRepository repository;
    private final SkillEventPublisher events;

    public ManageSkillsService(SkillRepository repository, SkillEventPublisher events) {
        this.repository = repository;
        this.events = events;
    }

    @Override
    public Skill createSkill(String name) {
        Skill skill = Skill.create(name);
        if (repository.findByNameIgnoreCase(skill.name()).filter(existing -> !existing.approved()).isPresent()) {
            throw new SkillAwaitsReviewException();
        }
        return repository.save(skill);
    }

    @Override
    public Skill addSkill(String name, String userId) {
        return repository.saveAdded(Skill.addedByUser(name), userId, Skill.MAX_WAITING_PER_PERSON);
    }

    @Override
    public Skill getSkill(UUID skillId) {
        return repository.findById(skillId)
                .orElseThrow(() -> new ResourceNotFoundException("Skill not found"));
    }

    @Override
    public Skill getSkillByName(String name) {
        return repository.findByNameIgnoreCase(name.trim())
                .orElseThrow(() -> new ResourceNotFoundException("Skill not found"));
    }
    
    /**
     * Using custom count query when filtering with pageable, because Spring Data JDBC does not support it out of the box.
     * Without it Spring creates COUNT query including ORDER BY clause which causes syntax error in some databases.
     */
    @Override
    public Page<Skill> getSkills(String query, Pageable pageable) {
        List<Skill> content;
        long total;

        if (query != null && !query.isBlank()) {
            content = repository.findByNameContainingIgnoreCase(query, pageable);
            total = repository.countByNameContainingIgnoreCase(query);
        } else {
            Page<Skill> page = repository.findAll(pageable);
            content = page.getContent();
            total = page.getTotalElements();
        }

        return new PageImpl<>(content, pageable, total);
    }

    @Override
    public Page<Skill> getSkillsByIds(List<UUID> ids, Pageable pageable) {
        return new PageImpl<>(repository.findByIdIn(ids, pageable), pageable, repository.countByIdIn(ids));
    }

    @Override
    public void deleteSkill(UUID skillId) {
        // The event follows the delete: its consumers remove data, so it must not leave for a
        // skill that is still there. It leaves for an unknown ID too, so that deleting again
        // repairs a delete whose cache eviction or publishing failed.
        repository.deleteById(skillId);
        events.publishSkillDeletedEvent(new SkillDeletedEvent(skillId));
    }

    @Override
    public Page<WaitingSkill> getWaitingSkills(Pageable pageable) {
        return repository.findWaiting(pageable);
    }

    @Override
    public Skill approveSkill(UUID skillId, String newName, String adminId) {
        String normalized = newName == null ? null : SkillName.of(newName).value();
        Skill approved = repository.approveWaiting(skillId, normalized)
                .orElseThrow(() -> repository.existsById(skillId)
                        ? new SkillAlreadyApprovedException()
                        : new ResourceNotFoundException("Skill not found"));
        // The log is the only record of who decided, and of when
        log.info("Skill {} approved{} by {}", skillId, normalized == null ? "" : " with an edited name", adminId);
        return approved;
    }

    @Override
    public void rejectSkill(UUID skillId, String adminId) {
        if (!repository.deleteWaiting(skillId) && repository.existsById(skillId)) {
            throw new SkillAlreadyApprovedException();
        }
        log.info("Skill {} rejected by {}", skillId, adminId);
        events.publishSkillDeletedEvent(new SkillDeletedEvent(skillId));
    }
}
