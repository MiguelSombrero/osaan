package com.github.miguelsombrero.osaan.skill_catalog_service.infrastructure.messaging;

import com.github.miguelsombrero.osaan.core.event.SkillDeletedEventExample;
import com.github.miguelsombrero.osaan.skill_catalog_service.RabbitMqTestcontainersConfiguration;
import com.github.miguelsombrero.osaan.skill_catalog_service.TestcontainersConfiguration;
import com.github.miguelsombrero.osaan.skill_catalog_service.application.port.ManageSkillsPort;
import io.micrometer.tracing.CurrentTraceContext;
import io.micrometer.tracing.TraceContext;
import io.micrometer.tracing.Tracer;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.amqp.core.AmqpAdmin;
import org.springframework.amqp.core.BindingBuilder;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.core.Queue;
import org.springframework.amqp.core.TopicExchange;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import tools.jackson.databind.json.JsonMapper;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

// The "test" profile keeps the cache in memory, so no Valkey is needed
@SpringBootTest(properties = "management.tracing.export.zipkin.enabled=false")
@Import({TestcontainersConfiguration.class, RabbitMqTestcontainersConfiguration.class})
@ActiveProfiles("test")
class SkillDeletedEventProducerIT {

    private static final SkillDeletedEventExample EXAMPLE = SkillDeletedEventExample.load();
    private static final UUID SKILL_ID = UUID.fromString(EXAMPLE.payload().get("skillId").asString());
    // Durable: RabbitMQ 4.3 refuses a transient queue unless it is exclusive
    private static final Queue QUEUE = new Queue("producer-it");

    @Autowired
    private ManageSkillsPort skills;

    @Autowired
    private AmqpAdmin amqpAdmin;

    @Autowired
    private RabbitTemplate rabbitTemplate;

    @Autowired
    private Tracer tracer;

    @BeforeEach
    void listenOnTheDestination() {
        TopicExchange destination = new TopicExchange(SkillDeletedEventExample.DESTINATION);
        amqpAdmin.declareExchange(destination);
        amqpAdmin.declareQueue(QUEUE);
        amqpAdmin.declareBinding(BindingBuilder.bind(QUEUE).to(destination).with("#"));
        amqpAdmin.purgeQueue(QUEUE.getName());
    }

    @Test
    void deletingASkillPublishesTheExampleMessage() {
        // Run inside the trace of the example, as a request carrying its traceparent would
        try (CurrentTraceContext.Scope ignored = tracer.currentTraceContext().newScope(exampleTrace())) {
            skills.deleteSkill(SKILL_ID);
        }

        Message published = rabbitTemplate.receive(QUEUE.getName(), 10_000);
        assertThat(published).isNotNull();
        assertThat(JsonMapper.builder().build().readTree(published.getBody())).isEqualTo(EXAMPLE.payload());
        Map<String, Object> headers = new HashMap<>(published.getMessageProperties().getHeaders());
        headers.put("contentType", published.getMessageProperties().getContentType());
        assertThat(headers).containsOnlyKeys(EXAMPLE.headers().keySet().toArray(String[]::new));
        assertThat(headers.get("contentType")).isEqualTo(EXAMPLE.headers().get("contentType"));
        // Same trace as the example; publishing is a step of its own, so the span id is new
        String[] expected = EXAMPLE.headers().get("traceparent").split("-");
        assertThat(headers.get("traceparent").toString())
                .matches(String.join("-", expected[0], expected[1], "[0-9a-f]{16}", expected[3]));
    }

    // A delete whose eviction or publishing failed after the skill was removed is repaired by
    // deleting again
    @Test
    void deletingASkillThatIsAlreadyGonePublishesAgain() {
        UUID skillId = skills.createSkill("deleted twice").id();

        skills.deleteSkill(skillId);
        skills.deleteSkill(skillId);

        assertThat(rabbitTemplate.receive(QUEUE.getName(), 10_000)).isNotNull();
        assertThat(rabbitTemplate.receive(QUEUE.getName(), 10_000)).isNotNull();
    }

    private TraceContext exampleTrace() {
        String[] traceparent = EXAMPLE.headers().get("traceparent").split("-");
        return tracer.traceContextBuilder()
                .traceId(traceparent[1])
                .spanId(traceparent[2])
                .sampled(true)
                .build();
    }
}
