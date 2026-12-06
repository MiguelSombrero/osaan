package com.github.miguelsombrero.osaan.skill_catalog_service.infrastructure.cache;

import com.github.miguelsombrero.osaan.core.testcontainers.ComposeImages;
import com.github.miguelsombrero.osaan.skill_catalog_service.TestcontainersConfiguration;
import com.github.miguelsombrero.osaan.skill_catalog_service.application.port.ManageSkillsPort;
import com.github.miguelsombrero.osaan.skill_catalog_service.application.port.SkillEventPublisher;
import com.github.miguelsombrero.osaan.skill_catalog_service.domain.entity.Skill;
import com.github.miguelsombrero.osaan.skill_catalog_service.infrastructure.persistence.repository.SkillRepositoryAdapter;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.cloud.stream.binder.test.EnableTestBinder;
import org.springframework.cache.CacheManager;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.data.redis.cache.RedisCacheManager;
import org.springframework.data.redis.core.RedisCallback;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.testcontainers.containers.GenericContainer;

import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

/**
 * Runs without a profile, so the cache is the one k3d runs: {@code RedisCacheConfig}.
 */
@SpringBootTest
@EnableTestBinder
@Import(TestcontainersConfiguration.class)
class RedisSkillCacheIT {

    private static final Skill JAVA = new Skill(UUID.fromString("a3f8c2de-4b19-4f7d-9c72-6a0f4b1d93c5"), "java");
    private static final String ID_KEY_PREFIX = "skills::skill-catalog:skill:id:";

    @TestConfiguration(proxyBeanMethods = false)
    static class ValkeyConfiguration {

        @Bean
        @ServiceConnection(name = "redis")
        GenericContainer<?> valkeyContainer() {
            // The image Compose runs, which follows the k3d pin.
            return new GenericContainer<>(ComposeImages.of("valkey/valkey")).withExposedPorts(6379);
        }
    }

    @Autowired
    private ManageSkillsPort manageSkillsPort;

    @Autowired
    private CacheManager cacheManager;

    @Autowired
    private StringRedisTemplate redis;

    @MockitoSpyBean
    private SkillRepositoryAdapter skillRepositoryAdapter;

    // The test binder confirms nothing, and the cache is what this test is about
    @MockitoBean
    private SkillEventPublisher events;

    @BeforeEach
    void emptyCache() {
        assertThat(cacheManager).isInstanceOf(RedisCacheManager.class);
        cacheManager.getCache(CacheNames.SKILLS).invalidate();
    }

    @Test
    void getSkill_secondLookup_isServedFromTheCache() {
        assertThat(manageSkillsPort.getSkill(JAVA.id())).isEqualTo(JAVA);
        assertThat(manageSkillsPort.getSkill(JAVA.id())).isEqualTo(JAVA);

        verify(skillRepositoryAdapter).findById(JAVA.id());
    }

    @Test
    void getSkillByName_mixedCaseWithPadding_isFoundAndCachedByName() {
        assertThat(manageSkillsPort.getSkillByName(" JaVa ")).isEqualTo(JAVA);
        assertThat(manageSkillsPort.getSkillByName("java")).isEqualTo(JAVA);

        verify(skillRepositoryAdapter).findByNameIgnoreCase(anyString());
    }

    @Test
    void getSkill_entryInTheExistingJsonFormat_isRead() {
        // Not in the database, so only the cache can answer.
        Skill cached = new Skill(UUID.randomUUID(), "only in the cache");
        redis.opsForValue().set(ID_KEY_PREFIX + cached.id(), json(cached));

        assertThat(manageSkillsPort.getSkill(cached.id())).isEqualTo(cached);

        verify(skillRepositoryAdapter, never()).findById(cached.id());
    }

    @Test
    void getSkill_storesWithTheExistingKeyJsonFormatAndExpiry() {
        manageSkillsPort.getSkill(JAVA.id());

        String key = ID_KEY_PREFIX + JAVA.id();
        assertThat(redis.opsForValue().get(key)).isEqualTo(json(JAVA));
        assertThat(redis.getExpire(key, TimeUnit.SECONDS)).isBetween(3500L, 3600L);
    }

    @Test
    void getSkill_storesTheSkillBeforeReturning() {
        pauseWrites();

        manageSkillsPort.getSkill(JAVA.id());

        assertThat(redis.opsForValue().get(ID_KEY_PREFIX + JAVA.id())).isEqualTo(json(JAVA));
    }

    @Test
    void deleteSkill_evictsTheSkillBeforeReturning() {
        Skill created = manageSkillsPort.createSkill("deleted from the cache");
        pauseWrites();

        manageSkillsPort.deleteSkill(created.id());

        assertThat(redis.hasKey(ID_KEY_PREFIX + created.id())).isFalse();
        assertThat(redis.hasKey("skills::skill-catalog:skill:name:" + created.name())).isFalse();
    }

    /** Holds Valkey's writes for a second, reads still answer: a write nobody waited for is not there yet. */
    private void pauseWrites() {
        redis.execute((RedisCallback<Object>) connection -> connection.execute("CLIENT",
                "PAUSE".getBytes(StandardCharsets.UTF_8),
                "1000".getBytes(StandardCharsets.UTF_8),
                "WRITE".getBytes(StandardCharsets.UTF_8)));
    }

    private static String json(Skill skill) {
        return "{\"id\":\"" + skill.id() + "\",\"name\":\"" + skill.name() + "\"}";
    }
}
