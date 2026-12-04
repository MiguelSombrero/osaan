package com.github.miguelsombrero.osaan.competence_profile_service.infrastructure.messaging;

import com.github.miguelsombrero.osaan.competence_profile_service.RabbitMqTestcontainersConfiguration;
import com.github.miguelsombrero.osaan.competence_profile_service.TestcontainersConfiguration;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.Competence;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.repository.CompetenceRepository;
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

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

@SpringBootTest(properties = {
        "app.auth.disabled=true",
        "management.tracing.export.otlp.enabled=false"
})
@Import({TestcontainersConfiguration.class, RabbitMqTestcontainersConfiguration.class})
class SkillDeletedEventConsumerIT {

    private static final SkillDeletedEventExample EXAMPLE = SkillDeletedEventExample.load();
    private static final UUID DELETED_SKILL_ID =
            UUID.fromString(EXAMPLE.payload().get("skillId").asString());
    private static final String DEAD_LETTER_QUEUE =
            SkillDeletedEventExample.DESTINATION + ".competence-profile-service.dlq";

    @Autowired
    private CompetenceRepository repository;

    @Autowired
    private RabbitTemplate rabbitTemplate;

    @Autowired
    private AmqpAdmin amqpAdmin;

    @Autowired
    private JdbcTemplate jdbc;

    @BeforeEach
    void setUp() {
        jdbc.update("DELETE FROM competences");
    }

    @Test
    void skillDeleted_exampleMessage_removesEveryCompetenceOfThatSkillOnly() {
        UUID otherSkillId = UUID.randomUUID();
        UUID annaId = UUID.randomUUID();
        UUID mikkoId = UUID.randomUUID();
        repository.save(new Competence(null, annaId, DELETED_SKILL_ID, 4));
        repository.save(new Competence(null, mikkoId, DELETED_SKILL_ID, 1));
        Competence annasOther = repository.save(new Competence(null, annaId, otherSkillId, 4));
        Competence mikkosOther = repository.save(new Competence(null, mikkoId, otherSkillId, 1));

        publish(EXAMPLE.payloadBytes());

        await().atMost(Duration.ofSeconds(10))
                .untilAsserted(() -> assertThat(repository.findBySkillId(DELETED_SKILL_ID)).isEmpty());
        assertThat(jdbc.queryForList("SELECT id FROM competences", UUID.class))
                .containsExactlyInAnyOrderElementsOf(List.of(annasOther.getId(), mikkosOther.getId()));
    }

    @Test
    void skillDeleted_unreadableMessage_landsInTheDeadLetterQueue() {
        amqpAdmin.purgeQueue(DEAD_LETTER_QUEUE);
        byte[] unreadable = "not an event".getBytes(StandardCharsets.UTF_8);

        publish(unreadable);

        Message deadLetter = rabbitTemplate.receive(DEAD_LETTER_QUEUE, 20_000);
        assertThat(deadLetter).isNotNull();
        assertThat(deadLetter.getBody()).isEqualTo(unreadable);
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
