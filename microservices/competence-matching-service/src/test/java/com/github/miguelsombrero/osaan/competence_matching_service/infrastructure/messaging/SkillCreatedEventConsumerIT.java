package com.github.miguelsombrero.osaan.competence_matching_service.infrastructure.messaging;

import com.github.miguelsombrero.osaan.competence_matching_service.RabbitMqTestcontainersConfiguration;
import com.github.miguelsombrero.osaan.competence_matching_service.TestcontainersConfiguration;
import com.github.miguelsombrero.osaan.competence_matching_service.domain.entity.Subscription;
import com.github.miguelsombrero.osaan.competence_matching_service.domain.repository.SubscriptionRepository;
import com.github.miguelsombrero.osaan.core.event.SkillCreatedEventExample;
import io.micrometer.tracing.Span;
import io.micrometer.tracing.Tracer;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.amqp.core.AmqpAdmin;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.core.MessageBuilder;
import org.springframework.amqp.core.MessageProperties;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.MailSendException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.after;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

// The mail sender is a mock, which the mail health check cannot use.
@SpringBootTest(properties = {
        "management.tracing.export.zipkin.enabled=false",
        "management.health.mail.enabled=false"
})
@Import({TestcontainersConfiguration.class, RabbitMqTestcontainersConfiguration.class})
class SkillCreatedEventConsumerIT {

    private static final SkillCreatedEventExample EXAMPLE = SkillCreatedEventExample.load();
    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final String EVENT_DEAD_LETTER_QUEUE =
            SkillCreatedEventExample.DESTINATION + ".competence-matching-service.dlq";
    private static final String NOTIFICATION_DEAD_LETTER_QUEUE =
            "subscription.notification.queue.competence-matching-service.dlq";

    @MockitoSpyBean
    private SubscriptionRepository subscriptions;

    @Autowired
    private RabbitTemplate rabbitTemplate;

    @Autowired
    private AmqpAdmin amqpAdmin;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private Tracer tracer;

    @MockitoBean
    private JavaMailSender mailSender;

    @BeforeEach
    void setUp() {
        jdbc.update("DELETE FROM subscriptions");
        amqpAdmin.purgeQueue(EVENT_DEAD_LETTER_QUEUE);
        amqpAdmin.purgeQueue(NOTIFICATION_DEAD_LETTER_QUEUE);
    }

    @Test
    void theExampleMessageSendsAnEmailForEachMatchingSubscription() {
        subscribe("exact@example.com", "Java", 4);
        subscribe("lower@example.com", "java", 2);
        subscribe("too-high@example.com", "Java", 5);
        subscribe("other-skill@example.com", "Python", 1);
        List<String> traceIds = new CopyOnWriteArrayList<>();
        doAnswer(invocation -> {
            Span span = tracer.currentSpan();
            traceIds.add(span == null ? "none" : span.context().traceId());
            return null;
        }).when(mailSender).send(any(SimpleMailMessage.class));

        publish(EXAMPLE.payloadBytes());

        // Wait out the whole window, so an email too many would show as well
        verify(mailSender, after(3000).times(2)).send(any(SimpleMailMessage.class));
        ArgumentCaptor<SimpleMailMessage> sent = ArgumentCaptor.captor();
        verify(mailSender, times(2)).send(sent.capture());
        assertThat(sent.getAllValues())
                .extracting(mail -> mail.getTo()[0])
                .containsExactlyInAnyOrder("exact@example.com", "lower@example.com");
        assertThat(sent.getAllValues()).allSatisfy(mail -> {
            assertThat(mail.getSubject()).isEqualTo("New Skill Created");
            assertThat(mail.getText()).isEqualTo("A new skill was created: Java with rating 4\n"
                    + "Added by: Anna Korhonen (anna.korhonen@example.com)");
        });
        assertThat(traceIds).containsOnly(EXAMPLE.headers().get("traceparent").split("-")[1]);
    }

    @Test
    void oneFailingRecipientNeitherRepeatsNorBlocksTheOthers() {
        subscribe("first@example.com", "Java", 4);
        subscribe("failing@example.com", "Java", 3);
        subscribe("twice@example.com", "Java", 1);
        subscribe("twice@example.com", "java", 2);
        subscribe("last@example.com", "Java", 2);
        doAnswer(invocation -> {
            SimpleMailMessage mail = invocation.getArgument(0);
            if (mail.getTo()[0].equals("failing@example.com")) {
                throw new MailSendException("mailbox unavailable");
            }
            return null;
        }).when(mailSender).send(any(SimpleMailMessage.class));

        publish(EXAMPLE.payloadBytes());

        // One email to each of the three others and three attempts at the failing one.
        // Wait out the whole window, so an email too many would show as well
        verify(mailSender, after(8000).times(6)).send(any(SimpleMailMessage.class));
        ArgumentCaptor<SimpleMailMessage> sent = ArgumentCaptor.captor();
        verify(mailSender, times(6)).send(sent.capture());
        assertThat(sent.getAllValues())
                .extracting(mail -> mail.getTo()[0])
                .containsExactlyInAnyOrder("first@example.com", "twice@example.com", "last@example.com",
                        "failing@example.com", "failing@example.com", "failing@example.com");

        Message deadLetter = rabbitTemplate.receive(NOTIFICATION_DEAD_LETTER_QUEUE, 20_000);
        assertThat(deadLetter).isNotNull();
        JsonNode notification = JSON.readTree(deadLetter.getBody());
        assertThat(notification.get("recipient").asString()).isEqualTo("failing@example.com");
        assertThat(notification.get("event")).isEqualTo(EXAMPLE.payload());
        assertThat(deadLetter.getMessageProperties().<Object>getHeader("x-exception-stacktrace").toString())
                .contains("mailbox unavailable");
        assertThat(rabbitTemplate.receive(NOTIFICATION_DEAD_LETTER_QUEUE, 1000)).isNull();
        assertThat(rabbitTemplate.receive(EVENT_DEAD_LETTER_QUEUE)).isNull();
    }

    @Test
    void anEventWhoseSubscriptionsCannotBeReadIsRetriedAndLandsInTheDeadLetterQueue() {
        doThrow(new DataAccessResourceFailureException("database down"))
                .when(subscriptions).findBySkillAndRatingLessThanEqual(anyString(), anyInt());

        publish(EXAMPLE.payloadBytes());

        Message deadLetter = rabbitTemplate.receive(EVENT_DEAD_LETTER_QUEUE, 20_000);
        assertThat(deadLetter).isNotNull();
        assertThat(JSON.readTree(deadLetter.getBody())).isEqualTo(EXAMPLE.payload());
        verify(subscriptions, times(3)).findBySkillAndRatingLessThanEqual(anyString(), anyInt());
        verifyNoInteractions(mailSender);
    }

    @Test
    void anUnreadableMessageLandsInTheDeadLetterQueue() {
        byte[] unreadable = "not an event".getBytes(StandardCharsets.UTF_8);

        publish(unreadable);

        Message deadLetter = rabbitTemplate.receive(EVENT_DEAD_LETTER_QUEUE, 20_000);
        assertThat(deadLetter).isNotNull();
        assertThat(deadLetter.getBody()).isEqualTo(unreadable);
        verifyNoInteractions(mailSender);
    }

    private void subscribe(String email, String skill, int rating) {
        subscriptions.save(new Subscription(null, "user-" + email, email, skill, rating, Instant.now()));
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
        rabbitTemplate.send(SkillCreatedEventExample.DESTINATION, SkillCreatedEventExample.DESTINATION,
                MessageBuilder.withBody(payload).andProperties(properties).build());
    }
}
