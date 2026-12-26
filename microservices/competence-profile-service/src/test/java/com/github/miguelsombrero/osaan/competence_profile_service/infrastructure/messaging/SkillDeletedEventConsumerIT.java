package com.github.miguelsombrero.osaan.competence_profile_service.infrastructure.messaging;

import com.github.miguelsombrero.osaan.competence_profile_service.RabbitMqTestcontainersConfiguration;
import com.github.miguelsombrero.osaan.competence_profile_service.StubHttpServer;
import com.github.miguelsombrero.osaan.competence_profile_service.TestcontainersConfiguration;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.OwnCompetence;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.CompetenceEventPublisher;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.ManageOwnProfilePort;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.Competence;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.SkillCondition;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.repository.CompetenceRepository;
import com.github.miguelsombrero.osaan.core.event.CompetenceRatedEvent;
import com.github.miguelsombrero.osaan.core.event.SkillDeletedEventExample;
import com.github.miguelsombrero.osaan.core.security.AuthenticatedUser;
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
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.verify;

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

    private static final StubHttpServer SERVICES = new StubHttpServer();

    @DynamicPropertySource
    static void stubbedServices(DynamicPropertyRegistry registry) {
        registry.add("employee.service.url", SERVICES::url);
        registry.add("skill.service.url", SERVICES::url);
    }

    @MockitoSpyBean
    private CompetenceRepository repository;

    // What is published is not what this test is about, except that a removed competence is not
    @MockitoBean
    private CompetenceEventPublisher events;

    @Autowired
    private ManageOwnProfilePort ownProfile;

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
                .untilAsserted(() -> assertThat(competencesOfTheDeletedSkill()).isEmpty());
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

    @Test
    void skillDeleted_beforeTheSaveOfItsCompetence_theCompetenceDoesNotRemain() {
        UUID employeeId = UUID.randomUUID();
        UUID javaId = UUID.randomUUID();
        AuthenticatedUser user = new AuthenticatedUser("racer", "Anna", "Korhonen", "anna.korhonen@example.com");
        SERVICES.stub("GET", "/v1/employees/racer", 200, """
                {"id":"%s","firstName":"Anna","lastName":"Korhonen",\
                "email":"anna.korhonen@example.com","keycloakId":"racer"}""".formatted(employeeId));
        catalogHas(javaId, DELETED_SKILL_ID);
        // Another employee's competence, which shows when the event has been consumed
        repository.save(new Competence(null, UUID.randomUUID(), DELETED_SKILL_ID, 1));
        doAnswer(invocation -> {
            // After the save checked the skill: the catalog deletes it, publishes, and it is consumed
            catalogHas(javaId);
            publish(EXAMPLE.payloadBytes());
            await().atMost(Duration.ofSeconds(10))
                    .untilAsserted(() -> assertThat(competencesOfTheDeletedSkill()).isEmpty());
            return invocation.callRealMethod();
        }).when(repository).saveAll(anyList());

        List<Competence> saved = ownProfile.saveCompetences(user, List.of(
                new Competence(null, null, DELETED_SKILL_ID, 4),
                new Competence(null, null, javaId, 3)));

        assertThat(competencesOfTheDeletedSkill()).isEmpty();
        assertThat(saved).extracting(Competence::getSkillId).containsExactly(javaId);
        verify(events).publishCompetenceRated(argThat((CompetenceRatedEvent event) -> event.changes().getFirst().skillId().equals(javaId)));
        verify(events).publishCompetenceRated(any());
        assertThat(ownProfile.getProfile(user).competences())
                .extracting(OwnCompetence::skillName)
                .containsExactly("skill " + javaId);
    }

    private List<Competence> competencesOfTheDeletedSkill() {
        return repository.findMeetingAny(List.of(new SkillCondition(DELETED_SKILL_ID, 1)));
    }

    private static void catalogHas(UUID... skillIds) {
        String skills = Stream.of(skillIds)
                .map(id -> "{\"id\":\"%s\",\"name\":\"skill %s\"}".formatted(id, id))
                .collect(Collectors.joining(","));
        SERVICES.stub("GET", "/v1/skills/by-ids", 200, "{\"skills\":[" + skills + "]}");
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
