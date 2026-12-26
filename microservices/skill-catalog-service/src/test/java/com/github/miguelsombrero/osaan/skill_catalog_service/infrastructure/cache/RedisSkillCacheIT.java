package com.github.miguelsombrero.osaan.skill_catalog_service.infrastructure.cache;

import com.github.miguelsombrero.osaan.skill_catalog_service.domain.valueobject.SkillSource;
import com.github.miguelsombrero.osaan.core.exception.ResourceNotFoundException;
import com.github.miguelsombrero.osaan.core.testcontainers.ComposeImages;
import com.github.miguelsombrero.osaan.skill_catalog_service.TestcontainersConfiguration;
import com.github.miguelsombrero.osaan.skill_catalog_service.application.port.ManageSkillsPort;
import com.github.miguelsombrero.osaan.skill_catalog_service.application.port.SkillEventPublisher;
import com.github.miguelsombrero.osaan.skill_catalog_service.domain.entity.Skill;
import com.github.miguelsombrero.osaan.skill_catalog_service.infrastructure.persistence.repository.SkillRepositoryAdapter;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.health.contributor.ReactiveHealthIndicator;
import org.springframework.boot.health.contributor.Status;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.cloud.stream.binder.test.EnableTestBinder;
import org.springframework.cache.CacheManager;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.dao.QueryTimeoutException;
import org.springframework.data.redis.cache.RedisCacheManager;
import org.springframework.data.redis.connection.RedisStandaloneConfiguration;
import org.springframework.data.redis.connection.lettuce.LettuceConnectionFactory;
import org.springframework.data.redis.core.RedisCallback;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.test.context.DynamicPropertyRegistrar;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.testcontainers.containers.GenericContainer;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

/**
 * Runs without a profile, so the cache is the one k3d runs: {@code RedisCacheConfig}. Valkey declares
 * the users k3d does: default is off, and the service's own user is held to its keys and commands.
 */
@SpringBootTest
@EnableTestBinder
@Import(TestcontainersConfiguration.class)
class RedisSkillCacheIT {

    private static final Skill JAVA = new Skill(UUID.fromString("a3f8c2de-4b19-4f7d-9c72-6a0f4b1d93c5"), "java", SkillSource.ADMIN, true);
    private static final String ID_KEY_PREFIX = "skills::skill-catalog:skill:id:";
    private static final String APP_USER = "skill-catalog-service";
    private static final String APP_PASSWORD = "app-test";

    @TestConfiguration(proxyBeanMethods = false)
    static class ValkeyConfiguration {

        @Bean
        GenericContainer<?> valkeyContainer() throws IOException {
            List<String> command = new ArrayList<>(List.of("valkey-server"));
            command.addAll(List.of("--user", "default", "on", ">unused"));
            command.addAll(rulesOf("default"));
            command.addAll(List.of("--user", APP_USER, "on", ">" + APP_PASSWORD));
            command.addAll(rulesOf(APP_USER));
            command.addAll(List.of("--user", "inspector", "on", ">inspector-test", "~*", "+@all"));
            return new GenericContainer<>(ComposeImages.of("valkey/valkey"))
                    .withExposedPorts(6379)
                    .withCommand(command.toArray(String[]::new));
        }

        @Bean
        DynamicPropertyRegistrar valkeyProperties(GenericContainer<?> valkeyContainer) {
            return registry -> {
                registry.add("spring.data.redis.host", valkeyContainer::getHost);
                registry.add("spring.data.redis.port", () -> valkeyContainer.getMappedPort(6379));
                registry.add("spring.data.redis.username", () -> APP_USER);
                registry.add("spring.data.redis.password", () -> APP_PASSWORD);
            };
        }

        private static List<String> rulesOf(String user) throws IOException {
            Matcher permissions = Pattern
                    .compile("^ +" + user + ":\\n(?: +#.*\\n)* +permissions: \"(.+)\"", Pattern.MULTILINE)
                    .matcher(Files.readString(Path.of("..", "..", "argocd", "apps", "valkey-app.yaml")));
            assertThat(permissions.find()).as("a Valkey user %s", user).isTrue();
            return List.of(permissions.group(1).split(" "));
        }
    }

    @Autowired
    private ManageSkillsPort manageSkillsPort;

    @Autowired
    private CacheManager cacheManager;

    // Reactor comes with Lettuce, so Boot checks Valkey with the reactive indicator
    @Autowired
    @Qualifier("redisHealthContributor")
    private ReactiveHealthIndicator redisHealth;

    @Autowired
    @Qualifier("valkeyContainer")
    private GenericContainer<?> valkey;

    // The test's own look at the keys, as a user that may do anything
    private LettuceConnectionFactory inspectorConnections;
    private StringRedisTemplate redis;

    @MockitoSpyBean
    private SkillRepositoryAdapter skillRepositoryAdapter;

    // The test binder confirms nothing, and the cache is what this test is about
    @MockitoBean
    private SkillEventPublisher events;

    @BeforeEach
    void connectInspector() {
        RedisStandaloneConfiguration server =
                new RedisStandaloneConfiguration(valkey.getHost(), valkey.getMappedPort(6379));
        server.setUsername("inspector");
        server.setPassword("inspector-test");
        inspectorConnections = new LettuceConnectionFactory(server);
        inspectorConnections.afterPropertiesSet();
        inspectorConnections.start();
        redis = new StringRedisTemplate(inspectorConnections);
    }

    @AfterEach
    void disconnectInspector() {
        inspectorConnections.destroy();
    }

    @BeforeEach
    void emptyCache() {
        assertThat(cacheManager).isInstanceOf(RedisCacheManager.class);
        cacheManager.getCache(CacheNames.SKILLS).invalidate();
    }

    @Test
    void getSkill_silentValkey_timesOutWithinThreeSeconds() {
        redis.execute((RedisCallback<Object>) connection -> connection.execute("CLIENT",
                "PAUSE".getBytes(StandardCharsets.UTF_8), "4000".getBytes(StandardCharsets.UTF_8)));

        long start = System.nanoTime();
        assertThatThrownBy(() -> manageSkillsPort.getSkill(JAVA.id())).isInstanceOf(QueryTimeoutException.class);
        assertThat(Duration.ofNanos(System.nanoTime() - start)).isLessThan(Duration.ofSeconds(3));
    }

    @Test
    void health_asTheServicesValkeyUser_isUp() {
        assertThat(redisHealth.health().block(Duration.ofSeconds(10)).getStatus()).isEqualTo(Status.UP);
    }

    @Test
    void getSkill_secondLookup_isServedFromTheCache() {
        assertThat(manageSkillsPort.getSkill(JAVA.id())).isEqualTo(JAVA);
        clearInvocations(skillRepositoryAdapter);
        assertThat(manageSkillsPort.getSkill(JAVA.id())).isEqualTo(JAVA);

        verifyNoInteractions(skillRepositoryAdapter);
    }

    @Test
    void getSkillByName_mixedCaseWithPadding_isFoundAndCachedByName() {
        assertThat(manageSkillsPort.getSkillByName(" JaVa ")).isEqualTo(JAVA);
        assertThat(manageSkillsPort.getSkillByName("java")).isEqualTo(JAVA);

        verify(skillRepositoryAdapter).findByNameIgnoreCase(anyString());
    }

    @Test
    void getSkill_entryCachedWithoutSourceAndApproval_isReadAsAnApprovedAdminSkill() {
        // Not in the database, so only the cache can answer.
        UUID id = UUID.randomUUID();
        redis.opsForValue().set(ID_KEY_PREFIX + id, "{\"id\":\"" + id + "\",\"name\":\"only in the cache\"}");

        assertThat(manageSkillsPort.getSkill(id))
                .isEqualTo(new Skill(id, "only in the cache", SkillSource.ADMIN, true));

        verify(skillRepositoryAdapter, never()).findById(id);
    }

    @Test
    void getSkill_waitingSkill_staysWaitingThroughTheCache() {
        Skill added = manageSkillsPort.addSkill("waiting in the cache", UUID.randomUUID().toString());
        clearInvocations(skillRepositoryAdapter);

        assertThat(manageSkillsPort.getSkill(added.id()).approved()).isFalse();

        verifyNoInteractions(skillRepositoryAdapter);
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

    @Test
    void deleteSkill_lookupsBetweenItsSteps_leaveNoCachedCopy() throws Exception {
        Skill created = manageSkillsPort.createSkill("read during its delete");
        CountDownLatch deleting = new CountDownLatch(1);
        CountDownLatch lookedUp = new CountDownLatch(1);
        doAnswer(invocation -> {
            deleting.countDown();
            await(lookedUp);
            return invocation.callRealMethod();
        }).when(skillRepositoryAdapter).deleteById(created.id());

        CompletableFuture<Void> delete = CompletableFuture.runAsync(() -> manageSkillsPort.deleteSkill(created.id()));
        await(deleting);
        // The row is still there, so both lookups find it
        manageSkillsPort.getSkill(created.id());
        manageSkillsPort.getSkillByName(created.name());
        lookedUp.countDown();
        delete.get(10, TimeUnit.SECONDS);

        assertGone(created);
    }

    @Test
    void deleteSkill_whileALookupHoldsTheRow_leavesNoCachedCopy() throws Exception {
        Skill created = manageSkillsPort.createSkill("cached after its delete");
        cacheManager.getCache(CacheNames.SKILLS).invalidate();
        CountDownLatch rowRead = new CountDownLatch(1);
        CountDownLatch deleted = new CountDownLatch(1);
        doAnswer(invocation -> {
            Object row = invocation.callRealMethod();
            rowRead.countDown();
            await(deleted);
            return row;
        }).when(skillRepositoryAdapter).findByNameIgnoreCase(created.name());

        CompletableFuture<Skill> lookup =
                CompletableFuture.supplyAsync(() -> manageSkillsPort.getSkillByName(created.name()));
        await(rowRead);
        manageSkillsPort.deleteSkill(created.id());
        deleted.countDown();
        // It began before the delete, so either answer is right; what it leaves behind is not
        lookup.handle((skill, failure) -> skill).get(10, TimeUnit.SECONDS);

        reset(skillRepositoryAdapter);
        assertGone(created);
    }

    @Test
    void approveSkill_withAnEditedName_theNewNameFindsTheSkillAndTheOldOneDoesNot() {
        Skill added = manageSkillsPort.addSkill("cached old name", UUID.randomUUID().toString());
        manageSkillsPort.getSkill(added.id());
        manageSkillsPort.getSkillByName("cached old name");

        manageSkillsPort.approveSkill(added.id(), "cached new name", "admin");

        Skill approved = new Skill(added.id(), "cached new name", SkillSource.USER, true);
        assertThat(manageSkillsPort.getSkill(added.id())).isEqualTo(approved);
        assertThat(manageSkillsPort.getSkillByName("cached new name")).isEqualTo(approved);
        assertThatThrownBy(() -> manageSkillsPort.getSkillByName("cached old name"))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void approveSkill_whileALookupHoldsTheOldRow_leavesNoCachedCopyOfIt() throws Exception {
        Skill added = manageSkillsPort.addSkill("read before approval", UUID.randomUUID().toString());
        cacheManager.getCache(CacheNames.SKILLS).invalidate();
        CountDownLatch rowRead = new CountDownLatch(1);
        CountDownLatch approved = new CountDownLatch(1);
        doAnswer(invocation -> {
            Object row = invocation.callRealMethod();
            rowRead.countDown();
            await(approved);
            return row;
        }).when(skillRepositoryAdapter).findByNameIgnoreCase(added.name());

        CompletableFuture<Skill> lookup =
                CompletableFuture.supplyAsync(() -> manageSkillsPort.getSkillByName(added.name()));
        await(rowRead);
        manageSkillsPort.approveSkill(added.id(), "renamed during a lookup", "admin");
        approved.countDown();
        lookup.get(10, TimeUnit.SECONDS);

        reset(skillRepositoryAdapter);
        assertThatThrownBy(() -> manageSkillsPort.getSkillByName(added.name()))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void rejectSkill_cachedSkill_leavesNoCachedCopy() {
        Skill added = manageSkillsPort.addSkill("rejected from the cache", UUID.randomUUID().toString());
        manageSkillsPort.getSkill(added.id());
        manageSkillsPort.getSkillByName(added.name());

        manageSkillsPort.rejectSkill(added.id(), "admin");

        assertGone(added);
    }

    private void assertGone(Skill skill) {
        assertThat(redis.hasKey(ID_KEY_PREFIX + skill.id())).isFalse();
        assertThat(redis.hasKey("skills::skill-catalog:skill:name:" + skill.name())).isFalse();
        assertThatThrownBy(() -> manageSkillsPort.getSkill(skill.id())).isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> manageSkillsPort.getSkillByName(skill.name()))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    private static void await(CountDownLatch latch) throws InterruptedException {
        assertThat(latch.await(10, TimeUnit.SECONDS)).isTrue();
    }

    /** Holds Valkey's writes for a second, reads still answer: a write nobody waited for is not there yet. */
    private void pauseWrites() {
        redis.execute((RedisCallback<Object>) connection -> connection.execute("CLIENT",
                "PAUSE".getBytes(StandardCharsets.UTF_8),
                "1000".getBytes(StandardCharsets.UTF_8),
                "WRITE".getBytes(StandardCharsets.UTF_8)));
    }

    private static String json(Skill skill) {
        return "{\"id\":\"" + skill.id() + "\",\"name\":\"" + skill.name() + "\",\"source\":\"" + skill.source()
                + "\",\"approved\":" + skill.approved() + "}";
    }
}
