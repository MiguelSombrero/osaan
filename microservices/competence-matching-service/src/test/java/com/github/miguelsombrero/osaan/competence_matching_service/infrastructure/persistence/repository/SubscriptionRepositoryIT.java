package com.github.miguelsombrero.osaan.competence_matching_service.infrastructure.persistence.repository;

import com.github.miguelsombrero.osaan.competence_matching_service.TestcontainersConfiguration;
import com.github.miguelsombrero.osaan.competence_matching_service.domain.entity.Subscription;
import com.github.miguelsombrero.osaan.competence_matching_service.domain.entity.SubscriptionCondition;
import com.github.miguelsombrero.osaan.competence_matching_service.domain.repository.SubscriptionRepository;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.cloud.stream.binder.test.EnableTestBinder;
import org.springframework.context.ApplicationContext;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.testcontainers.rabbitmq.RabbitMQContainer;

import javax.sql.DataSource;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

// The mail sender is a mock, which the mail health check cannot use.
@SpringBootTest(properties = "management.health.mail.enabled=false")
@EnableTestBinder
@Import(TestcontainersConfiguration.class)
class SubscriptionRepositoryIT {

    @Autowired
    private ApplicationContext applicationContext;

    private static final Instant CREATED_AT = Instant.parse("2026-06-19T10:00:00Z");

    @Autowired
    private SubscriptionRepository repository;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private DataSource dataSource;

    @MockitoBean
    private JavaMailSender mailSender;

    // This test imports no RabbitMQ configuration, so its context has no RabbitMQ.
    @Test
    void context_hasNoContainerTheTestDidNotImport() {
        assertThat(applicationContext.getBeanNamesForType(RabbitMQContainer.class)).isEmpty();
    }

    @Test
    void findByUserId_returnsOnlyThatUsersSubscriptionsNewestFirstWithTheirConditionsInOrder() {
        String user = unique("user");
        UUID first = UUID.randomUUID();
        UUID second = UUID.randomUUID();
        Subscription older = repository.save(subscription(user, CREATED_AT, new SubscriptionCondition(first, 3)));
        Subscription newer = repository.save(subscription(user, CREATED_AT.plusSeconds(60),
                new SubscriptionCondition(second, 2), new SubscriptionCondition(first, 5)));
        repository.save(subscription(unique("user"), CREATED_AT, new SubscriptionCondition(first, 3)));

        assertThat(repository.findByUserId(user)).containsExactly(newer, older);
        assertThat(repository.findByUserId(user).get(0).getConditions())
                .containsExactly(new SubscriptionCondition(second, 2), new SubscriptionCondition(first, 5));
    }

    // The release before this one reads only these columns, and runs on this schema after a rollback
    @Test
    void save_writesTheFirstConditionWhereTheReleaseBeforeReadsIt() {
        UUID first = UUID.randomUUID();
        Subscription saved = repository.save(subscription(unique("user"), CREATED_AT,
                new SubscriptionCondition(first, 4), new SubscriptionCondition(UUID.randomUUID(), 2)));

        Map<String, Object> row = jdbc.queryForMap("SELECT skill_id, rating FROM subscriptions WHERE id = ?", saved.getId());

        assertThat(row.get("skill_id")).isEqualTo(first);
        assertThat(row.get("rating")).isEqualTo(4);
    }

    @Test
    void deleteByIdAndUserId_deletesTheOwnersSubscriptionOnly() {
        String user = unique("user");
        Subscription deleted = repository.save(subscription(user, CREATED_AT, new SubscriptionCondition(UUID.randomUUID(), 3)));
        Subscription kept = repository.save(subscription(user, CREATED_AT, new SubscriptionCondition(UUID.randomUUID(), 3)));

        assertThat(repository.deleteByIdAndUserId(deleted.getId(), user)).isEqualTo(1);
        assertThat(repository.findByUserId(user)).containsExactly(kept);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM subscription_conditions WHERE subscription_id = ?",
                Integer.class, deleted.getId())).isZero();
    }

    @Test
    void deleteByIdAndUserId_leavesAnotherUsersSubscription() {
        String owner = unique("user");
        Subscription subscription = repository.save(subscription(owner, CREATED_AT, new SubscriptionCondition(UUID.randomUUID(), 3)));

        assertThat(repository.deleteByIdAndUserId(subscription.getId(), unique("user"))).isZero();
        assertThat(repository.findByUserId(owner)).containsExactly(subscription);
    }

    @Test
    void findWithConditionReachedBy_returnsTheSubscriptionsWhoseMinimumTheChangeCrosses() {
        UUID skillId = UUID.randomUUID();
        UUID otherSkill = UUID.randomUUID();
        Subscription crossed = repository.save(subscription(unique("user"), CREATED_AT, new SubscriptionCondition(skillId, 3)));
        Subscription atNewRating = repository.save(subscription(unique("user"), CREATED_AT, new SubscriptionCondition(skillId, 4)));
        // Its other condition is the one the change crosses, and the subscription comes back whole
        Subscription second = repository.save(subscription(unique("user"), CREATED_AT,
                new SubscriptionCondition(otherSkill, 5), new SubscriptionCondition(skillId, 4)));
        repository.save(subscription(unique("user"), CREATED_AT, new SubscriptionCondition(skillId, 2)));
        repository.save(subscription(unique("user"), CREATED_AT, new SubscriptionCondition(skillId, 5)));
        repository.save(subscription(unique("user"), CREATED_AT, new SubscriptionCondition(otherSkill, 3)));

        assertThat(repository.findWithConditionReachedBy(skillId, 2, 4))
                .containsExactlyInAnyOrder(crossed, atNewRating, second);
    }

    @Test
    void findWithConditionReachedBy_ratingDrops_findsNothing() {
        UUID skillId = UUID.randomUUID();
        repository.save(subscription(unique("user"), CREATED_AT, new SubscriptionCondition(skillId, 3)));

        assertThat(repository.findWithConditionReachedBy(skillId, 5, 3)).isEmpty();
    }

    @Test
    void deleteBySkillId_deletesEverySubscriptionWithAConditionOnItWhole() {
        UUID deletedSkill = UUID.randomUUID();
        UUID otherSkill = UUID.randomUUID();
        String user = unique("user");
        Subscription first = repository.save(subscription(user, CREATED_AT, new SubscriptionCondition(deletedSkill, 2)));
        Subscription second = repository.save(subscription(unique("user"), CREATED_AT,
                new SubscriptionCondition(otherSkill, 4), new SubscriptionCondition(deletedSkill, 5)));
        Subscription kept = repository.save(subscription(user, CREATED_AT,
                new SubscriptionCondition(otherSkill, 3), new SubscriptionCondition(UUID.randomUUID(), 3)));

        assertThat(repository.deleteBySkillId(deletedSkill)).isEqualTo(2);

        assertThat(repository.findByUserId(user)).containsExactly(kept);
        assertThat(repository.findByUserId(second.getUserId())).isEmpty();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM subscription_conditions WHERE subscription_id IN (?, ?)",
                Integer.class, first.getId(), second.getId())).isZero();
    }

    @Test
    void updateEmailByUserId_changesEverySubscriptionOfThatUserOnly() {
        String user = unique("user");
        Subscription first = repository.save(subscription(user, CREATED_AT, new SubscriptionCondition(UUID.randomUUID(), 2)));
        Subscription second = repository.save(subscription(user, CREATED_AT.plusSeconds(60), new SubscriptionCondition(UUID.randomUUID(), 3)));
        Subscription other = repository.save(subscription(unique("user"), CREATED_AT, new SubscriptionCondition(UUID.randomUUID(), 3)));

        repository.updateEmailByUserId(user, "new@example.com");

        assertThat(repository.findByUserId(user))
                .extracting(Subscription::getId, Subscription::getEmail)
                .containsExactly(tuple(second.getId(), "new@example.com"), tuple(first.getId(), "new@example.com"));
        assertThat(repository.findByUserId(other.getUserId())).containsExactly(other);
    }

    // A subscription made by the release before the conditions existed holds its skill and minimum in the
    // columns of subscriptions alone, and the migration makes them its one condition
    @Test
    void migrate_subscriptionMadeBeforeTheConditionsTable_getsItsOneCondition() {
        Flyway flyway = Flyway.configure()
                .dataSource(dataSource)
                .schemas("before_conditions")
                .createSchemas(true)
                .locations("classpath:db/migration")
                .target("1")
                .load();
        flyway.migrate();
        UUID subscriptionId = UUID.randomUUID();
        UUID skillId = UUID.randomUUID();
        jdbc.update("INSERT INTO before_conditions.subscriptions (id, user_id, email, skill_id, rating) VALUES (?, 'user', 'a@example.com', ?, 4)",
                subscriptionId, skillId);

        Flyway.configure()
                .dataSource(dataSource)
                .schemas("before_conditions")
                .locations("classpath:db/migration")
                .load()
                .migrate();

        assertThat(jdbc.queryForList("SELECT ordinal, skill_id, min_rating FROM before_conditions.subscription_conditions WHERE subscription_id = ?",
                subscriptionId))
                .singleElement()
                .satisfies(row -> {
                    assertThat(row.get("ordinal")).isEqualTo(0);
                    assertThat(row.get("skill_id")).isEqualTo(skillId);
                    assertThat(row.get("min_rating")).isEqualTo(4);
                });
    }

    private static String unique(String prefix) {
        return prefix + "-" + UUID.randomUUID();
    }

    private static Subscription subscription(String user, Instant createdAt, SubscriptionCondition... conditions) {
        return new Subscription(null, user, "anna@example.com", List.of(conditions), createdAt);
    }
}
