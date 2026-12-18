package com.github.miguelsombrero.osaan.competence_matching_service.infrastructure.messaging;

import com.github.miguelsombrero.osaan.competence_matching_service.RabbitMqTestcontainersConfiguration;
import com.github.miguelsombrero.osaan.competence_matching_service.TestcontainersConfiguration;
import com.github.miguelsombrero.osaan.competence_matching_service.domain.entity.Subscription;
import com.github.miguelsombrero.osaan.competence_matching_service.domain.entity.SubscriptionCondition;
import com.github.miguelsombrero.osaan.competence_matching_service.domain.repository.SubscriptionRepository;
import com.github.miguelsombrero.osaan.core.event.SkillDeletedEventExample;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.amqp.core.AmqpAdmin;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.core.MessageBuilder;
import org.springframework.amqp.core.MessageProperties;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

// The mail sender is a mock, which the mail health check cannot use.
@SpringBootTest(properties = {
        "management.tracing.export.otlp.enabled=false",
        "management.health.mail.enabled=false"
})
@Import({TestcontainersConfiguration.class, RabbitMqTestcontainersConfiguration.class})
class SkillDeletedEventConsumerIT {

    private static final SkillDeletedEventExample EXAMPLE = SkillDeletedEventExample.load();
    private static final UUID DELETED_SKILL_ID = UUID.fromString(EXAMPLE.payload().get("skillId").asString());
    private static final String DEAD_LETTER_QUEUE =
            SkillDeletedEventExample.DESTINATION + ".competence-matching-service.dlq";

    @Autowired
    private SubscriptionRepository subscriptions;

    @Autowired
    private RabbitTemplate rabbitTemplate;

    @Autowired
    private AmqpAdmin amqpAdmin;

    @Autowired
    private JdbcTemplate jdbc;

    @MockitoBean
    private JavaMailSender mailSender;

    @BeforeEach
    void setUp() {
        jdbc.update("DELETE FROM subscriptions");
        amqpAdmin.purgeQueue(DEAD_LETTER_QUEUE);
    }

    // Handling the example twice is what a redelivery does
    @Test
    void skillDeleted_exampleMessage_removesThatSkillsSubscriptionsOnlyAndAgainIsHarmless() {
        UUID otherSkillId = UUID.randomUUID();
        subscribe("anna", DELETED_SKILL_ID);
        subscribe("mikko", DELETED_SKILL_ID);
        Subscription annasOther = subscribe("anna", otherSkillId);
        subscriptions.save(new Subscription(null, "jari", "jari@example.com",
                List.of(new SubscriptionCondition(otherSkillId, 3), new SubscriptionCondition(DELETED_SKILL_ID, 2)),
                Instant.now()));

        publish(EXAMPLE.payloadBytes());
        publish(EXAMPLE.payloadBytes());

        await().atMost(Duration.ofSeconds(10))
                .untilAsserted(() -> assertThat(jdbc.queryForList("SELECT id FROM subscriptions", UUID.class))
                        .containsExactlyElementsOf(List.of(annasOther.getId())));
        assertThat(rabbitTemplate.receive(DEAD_LETTER_QUEUE, 2000)).isNull();
    }

    @Test
    void skillDeleted_unreadableMessage_landsInTheDeadLetterQueue() {
        byte[] unreadable = "not an event".getBytes(StandardCharsets.UTF_8);

        publish(unreadable);

        Message deadLetter = rabbitTemplate.receive(DEAD_LETTER_QUEUE, 20_000);
        assertThat(deadLetter).isNotNull();
        assertThat(deadLetter.getBody()).isEqualTo(unreadable);
    }

    private Subscription subscribe(String user, UUID skillId) {
        return subscriptions.save(new Subscription(null, user, user + "@example.com",
                List.of(new SubscriptionCondition(skillId, 3)), Instant.now()));
    }

    // As the producer sends it: to the destination's exchange, with the example's headers
    private void publish(byte[] payload) {
        MessageProperties properties = new MessageProperties();
        EXAMPLE.headers().forEach((name, value) -> {
            if (name.equals("contentType")) {
                properties.setContentType(value);
            } else {
                properties.setHeader(name, value);
            }
        });
        rabbitTemplate.send(SkillDeletedEventExample.DESTINATION, SkillDeletedEventExample.DESTINATION,
                MessageBuilder.withBody(payload).andProperties(properties).build());
    }
}
