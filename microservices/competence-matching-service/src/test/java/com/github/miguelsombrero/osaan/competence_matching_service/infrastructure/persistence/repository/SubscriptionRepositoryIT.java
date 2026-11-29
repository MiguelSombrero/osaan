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
    void save_generatesAnIdAndKeepsTheFields() {
        String user = unique("user");

        Subscription saved = repository.save(subscription(user, "Java", 3, CREATED_AT));

        assertThat(saved.getId()).isNotNull();
        assertThat(repository.findByUserId(user)).containsExactly(
                new Subscription(saved.getId(), user, "anna@example.com", "Java", 3, CREATED_AT));
    }

    @Test
    void findByUserId_returnsOnlyThatUsersSubscriptionsNewestFirst() {
        String user = unique("user");
        Subscription older = repository.save(subscription(user, "Java", 3, CREATED_AT));
        Subscription newer = repository.save(subscription(user, "Docker", 2, CREATED_AT.plusSeconds(60)));
        repository.save(subscription(unique("user"), "Java", 3, CREATED_AT));

        assertThat(repository.findByUserId(user)).containsExactly(newer, older);
    }

    @Test
    void deleteByIdAndUserId_deletesTheOwnersSubscriptionOnly() {
        String user = unique("user");
        Subscription deleted = repository.save(subscription(user, "Java", 3, CREATED_AT));
        Subscription kept = repository.save(subscription(user, "Docker", 3, CREATED_AT));

        assertThat(repository.deleteByIdAndUserId(deleted.getId(), user)).isEqualTo(1);
        assertThat(repository.findByUserId(user)).containsExactly(kept);
    }

    @Test
    void deleteByIdAndUserId_leavesAnotherUsersSubscription() {
        String owner = unique("user");
        Subscription subscription = repository.save(subscription(owner, "Java", 3, CREATED_AT));

        assertThat(repository.deleteByIdAndUserId(subscription.getId(), unique("user"))).isZero();
        assertThat(repository.findByUserId(owner)).containsExactly(subscription);
    }

    @Test
    void findBySkillAndRating_matchesThatSkillUpToTheRating() {
        String skill = unique("skill");
        Subscription below = repository.save(subscription(unique("user"), skill, 2, CREATED_AT));
        Subscription exact = repository.save(subscription(unique("user"), skill, 3, CREATED_AT));
        repository.save(subscription(unique("user"), skill, 4, CREATED_AT));
        repository.save(subscription(unique("user"), unique("skill"), 1, CREATED_AT));

        assertThat(repository.findBySkillAndRatingLessThanEqual(skill, 3))
                .containsExactlyInAnyOrder(below, exact);
    }

    // Subscriptions are typed by hand, while events carry the catalog's spelling
    @Test
    void findBySkillAndRating_ignoresTheCaseOfTheSkillName() {
        String skill = unique("TypeScript");
        Subscription typedInLowerCase =
                repository.save(subscription(unique("user"), skill.toLowerCase(), 3, CREATED_AT));

        assertThat(repository.findBySkillAndRatingLessThanEqual(skill, 3)).containsExactly(typedInLowerCase);
    }

    private static String unique(String prefix) {
        return prefix + "-" + UUID.randomUUID();
    }

    private static Subscription subscription(String user, String skill, int rating, Instant createdAt) {
        return new Subscription(null, user, "anna@example.com", skill, rating, createdAt);
    }
}
