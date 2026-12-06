package com.github.miguelsombrero.osaan.competence_matching_service.infrastructure.persistence.repository;

import com.github.miguelsombrero.osaan.competence_matching_service.TestcontainersConfiguration;
import com.github.miguelsombrero.osaan.competence_matching_service.domain.entity.Subscription;
import com.github.miguelsombrero.osaan.competence_matching_service.domain.repository.SubscriptionRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.cloud.stream.binder.test.EnableTestBinder;
import org.springframework.context.ApplicationContext;
import org.springframework.context.annotation.Import;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.testcontainers.rabbitmq.RabbitMQContainer;

import java.time.Instant;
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

    @MockitoBean
    private JavaMailSender mailSender;

    // This test imports no RabbitMQ configuration, so its context has no RabbitMQ.
    @Test
    void context_hasNoContainerTheTestDidNotImport() {
        assertThat(applicationContext.getBeanNamesForType(RabbitMQContainer.class)).isEmpty();
    }

    @Test
    void findByUserId_returnsOnlyThatUsersSubscriptionsNewestFirst() {
        String user = unique("user");
        Subscription older = repository.save(subscription(user, UUID.randomUUID(), 3, CREATED_AT));
        Subscription newer = repository.save(subscription(user, UUID.randomUUID(), 2, CREATED_AT.plusSeconds(60)));
        repository.save(subscription(unique("user"), UUID.randomUUID(), 3, CREATED_AT));

        assertThat(repository.findByUserId(user)).containsExactly(newer, older);
    }

    @Test
    void deleteByIdAndUserId_deletesTheOwnersSubscriptionOnly() {
        String user = unique("user");
        Subscription deleted = repository.save(subscription(user, UUID.randomUUID(), 3, CREATED_AT));
        Subscription kept = repository.save(subscription(user, UUID.randomUUID(), 3, CREATED_AT));

        assertThat(repository.deleteByIdAndUserId(deleted.getId(), user)).isEqualTo(1);
        assertThat(repository.findByUserId(user)).containsExactly(kept);
    }

    @Test
    void deleteByIdAndUserId_leavesAnotherUsersSubscription() {
        String owner = unique("user");
        Subscription subscription = repository.save(subscription(owner, UUID.randomUUID(), 3, CREATED_AT));

        assertThat(repository.deleteByIdAndUserId(subscription.getId(), unique("user"))).isZero();
        assertThat(repository.findByUserId(owner)).containsExactly(subscription);
    }

    @Test
    void findBySkillIdAndRating_matchesThatSkillUpToTheRating() {
        UUID skillId = UUID.randomUUID();
        Subscription below = repository.save(subscription(unique("user"), skillId, 2, CREATED_AT));
        Subscription exact = repository.save(subscription(unique("user"), skillId, 3, CREATED_AT));
        repository.save(subscription(unique("user"), skillId, 4, CREATED_AT));
        repository.save(subscription(unique("user"), UUID.randomUUID(), 1, CREATED_AT));

        assertThat(repository.findBySkillIdAndRatingLessThanEqual(skillId, 3))
                .containsExactlyInAnyOrder(below, exact);
    }

    @Test
    void deleteBySkillId_deletesThatSkillsSubscriptionsOnly() {
        UUID deletedSkill = UUID.randomUUID();
        String user = unique("user");
        repository.save(subscription(user, deletedSkill, 2, CREATED_AT));
        repository.save(subscription(unique("user"), deletedSkill, 5, CREATED_AT));
        Subscription kept = repository.save(subscription(user, UUID.randomUUID(), 3, CREATED_AT));

        assertThat(repository.deleteBySkillId(deletedSkill)).isEqualTo(2);

        assertThat(repository.findBySkillIdAndRatingLessThanEqual(deletedSkill, 5)).isEmpty();
        assertThat(repository.findByUserId(user)).containsExactly(kept);
    }

    @Test
    void updateEmailByUserId_changesEverySubscriptionOfThatUserOnly() {
        String user = unique("user");
        Subscription first = repository.save(subscription(user, UUID.randomUUID(), 2, CREATED_AT));
        Subscription second = repository.save(subscription(user, UUID.randomUUID(), 3, CREATED_AT.plusSeconds(60)));
        Subscription other = repository.save(subscription(unique("user"), UUID.randomUUID(), 3, CREATED_AT));

        repository.updateEmailByUserId(user, "new@example.com");

        assertThat(repository.findByUserId(user))
                .extracting(Subscription::getId, Subscription::getEmail)
                .containsExactly(tuple(second.getId(), "new@example.com"), tuple(first.getId(), "new@example.com"));
        assertThat(repository.findByUserId(other.getUserId())).containsExactly(other);
    }

    private static String unique(String prefix) {
        return prefix + "-" + UUID.randomUUID();
    }

    private static Subscription subscription(String user, UUID skillId, int rating, Instant createdAt) {
        return new Subscription(null, user, "anna@example.com", skillId, rating, createdAt);
    }
}
