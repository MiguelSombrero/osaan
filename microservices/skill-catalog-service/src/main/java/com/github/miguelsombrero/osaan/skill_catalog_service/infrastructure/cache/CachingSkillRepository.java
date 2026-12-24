package com.github.miguelsombrero.osaan.skill_catalog_service.infrastructure.cache;

import com.github.miguelsombrero.osaan.skill_catalog_service.domain.entity.Skill;
import com.github.miguelsombrero.osaan.skill_catalog_service.domain.entity.WaitingSkill;
import com.github.miguelsombrero.osaan.skill_catalog_service.domain.repository.SkillRepository;
import com.github.miguelsombrero.osaan.skill_catalog_service.infrastructure.persistence.repository.SkillRepositoryAdapter;
import lombok.extern.slf4j.Slf4j;
import org.springframework.cache.Cache;
import org.springframework.cache.CacheManager;
import org.springframework.context.annotation.Primary;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Supplier;

/**
 * Repository decorator that adds cache-aside caching for skill lookups.
 * Caches findById and findByNameIgnoreCase; write-through on save and saveAdded; emptied on a delete or decision.
 * A deleted or decided skill is never left in the cache as it was, whatever lookups run meanwhile.
 */
@Slf4j
@Repository
@Primary
public class CachingSkillRepository implements SkillRepository {

    private static final String KEY_PREFIX = "skill-catalog:skill:";
    private static final String KEY_ID = KEY_PREFIX + "id:";
    private static final String KEY_NAME = KEY_PREFIX + "name:";

    private final SkillRepository delegate;
    private final Cache cache;

    public CachingSkillRepository(SkillRepositoryAdapter delegate, CacheManager cacheManager) {
        this.delegate = delegate;
        this.cache = cacheManager.getCache(CacheNames.SKILLS);
        if (this.cache == null) {
            throw new IllegalStateException("Skills cache not found. Ensure cache configuration provides cache named: "
                    + CacheNames.SKILLS);
        }
    }

    @Override
    public Optional<Skill> findById(UUID id) {
        String key = KEY_ID + id;
        Cache.ValueWrapper wrapper = cache.get(key);
        if (wrapper != null) {
            if (wrapper.get() instanceof Skill skill) {
                return Optional.of(skill);
            }
            log.warn("Evicting incompatible cache entry for key: {}", key);
            cache.evict(key);
        }
        return delegate.findById(id).flatMap(skill -> cacheUnlessChanged(key, skill));
    }

    @Override
    public Optional<Skill> findByNameIgnoreCase(String name) {
        String normalizedKey = normalizeForCacheKey(name);
        String key = KEY_NAME + normalizedKey;
        Cache.ValueWrapper wrapper = cache.get(key);
        if (wrapper != null) {
            if (wrapper.get() instanceof Skill skill) {
                return Optional.of(skill);
            }
            log.warn("Evicting incompatible cache entry for key: {}", key);
            cache.evict(key);
        }
        return delegate.findByNameIgnoreCase(name).flatMap(skill -> cacheUnlessChanged(key, skill));
    }

    @Override
    public Skill save(Skill skill) {
        return cached(delegate.save(skill));
    }

    @Override
    public Skill saveAdded(Skill skill, String addedBy, int waitingLimit) {
        return cached(delegate.saveAdded(skill, addedBy, waitingLimit));
    }

    @Override
    public Optional<Skill> approveWaiting(UUID id, String newName) {
        return changing(id, () -> delegate.approveWaiting(id, newName));
    }

    @Override
    public boolean deleteWaiting(UUID id) {
        return changing(id, () -> delegate.deleteWaiting(id));
    }

    @Override
    public boolean existsById(UUID id) {
        return delegate.existsById(id);
    }

    @Override
    public Page<WaitingSkill> findWaiting(Pageable pageable) {
        return delegate.findWaiting(pageable);
    }

    @Override
    public void deleteById(UUID id) {
        changing(id, () -> {
            delegate.deleteById(id);
            return null;
        });
    }

    @Override
    public Page<Skill> findAll(Pageable pageable) {
        return delegate.findAll(pageable);
    }

    @Override
    public List<Skill> findByNameContainingIgnoreCase(String name, Pageable pageable) {
        return delegate.findByNameContainingIgnoreCase(name, pageable);
    }

    @Override
    public long countByNameContainingIgnoreCase(String name) {
        return delegate.countByNameContainingIgnoreCase(name);
    }

    @Override
    public List<Skill> findByIdIn(Collection<UUID> ids, Pageable pageable) {
        return delegate.findByIdIn(ids, pageable);
    }

    @Override
    public long countByIdIn(Collection<UUID> ids) {
        return delegate.countByIdIn(ids);
    }

    private <T> T changing(UUID id, Supplier<T> write) {
        // A cache that is down fails the request here, while nothing has changed
        cache.evict(KEY_ID + id);
        T result = write.get();
        // Only after the write has committed, or a lookup would cache the old row again. All of it, even
        // when nothing changed, so that repeating repairs a failed eviction of a name no longer known.
        cache.invalidate();
        return result;
    }

    private Skill cached(Skill saved) {
        cacheUnlessChanged(KEY_ID + saved.id(), saved);
        cacheUnlessChanged(KEY_NAME + normalizeForCacheKey(saved.name()), saved);
        return saved;
    }

    /**
     * A delete or decision that committed after the row was read would be outlived by the put, so the row is
     * read again after it: a change this misses empties the cache later.
     */
    private Optional<Skill> cacheUnlessChanged(String key, Skill skill) {
        cache.put(key, skill);
        Optional<Skill> current = delegate.findById(skill.id());
        if (!current.equals(Optional.of(skill))) {
            cache.evict(key);
        }
        // A lookup that began before a change may answer with what it read
        return current.map(row -> skill);
    }

    private static String normalizeForCacheKey(String name) {
        return name == null ? "" : name.trim().toLowerCase();
    }
}
