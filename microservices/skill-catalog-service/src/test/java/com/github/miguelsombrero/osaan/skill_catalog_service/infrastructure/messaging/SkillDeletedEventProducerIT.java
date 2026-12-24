package com.github.miguelsombrero.osaan.skill_catalog_service.infrastructure.messaging;

import com.github.miguelsombrero.osaan.core.event.SkillDeletedEventExample;
import com.github.miguelsombrero.osaan.skill_catalog_service.RabbitMqTestcontainersConfiguration;
import com.github.miguelsombrero.osaan.skill_catalog_service.TestcontainersConfiguration;
import com.github.miguelsombrero.osaan.skill_catalog_service.application.port.ManageSkillsPort;
import io.micrometer.tracing.CurrentTraceContext;
import io.micrometer.tracing.TraceContext;
import io.micrometer.tracing.Tracer;
import org.junit.jupiter.api.Test;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import tools.jackson.databind.json.JsonMapper;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

// The "test" profile keeps the cache in memory, so no Valkey is needed
@SpringBootTest(properties = "management.tracing.export.otlp.enabled=false")
@Import({TestcontainersConfiguration.class, RabbitMqTestcontainersConfiguration.class})
@ActiveProfiles("test")
class SkillDeletedEventProducerIT {

    private static final SkillDeletedEventExample EXAMPLE = SkillDeletedEventExample.load();
    private static final UUID SKILL_ID = UUID.fromString(EXAMPLE.payload().get("skillId").asString());
    // The consumer's queue, which the producer declares: no consumer runs in this test, and an
    // event sent before the consumer has declared its queue would otherwise be dropped
    private static final String QUEUE = SkillDeletedEventExample.DESTINATION + ".competence-profile-service";
    private static final String MATCHING_QUEUE = SkillDeletedEventExample.DESTINATION + ".competence-matching-service";

    @Autowired
    private ManageSkillsPort skills;

    @Autowired
    private RabbitTemplate rabbitTemplate;

    @Autowired
    private Tracer tracer;

    @Test
    void deleteSkill_publishesTheExampleMessage() {
        // Run inside the trace of the example, as a request carrying its traceparent would
        try (CurrentTraceContext.Scope ignored = tracer.currentTraceContext().newScope(exampleTrace())) {
            skills.deleteSkill(SKILL_ID);
        }

        Message published = rabbitTemplate.receive(QUEUE, 10_000);
        assertThat(published).isNotNull();
        assertThat(JsonMapper.builder().build().readTree(published.getBody())).isEqualTo(EXAMPLE.payload());
        // Every consumer has a queue of its own
        Message forMatching = rabbitTemplate.receive(MATCHING_QUEUE, 10_000);
        assertThat(forMatching).isNotNull();
        assertThat(JsonMapper.builder().build().readTree(forMatching.getBody())).isEqualTo(EXAMPLE.payload());
        Map<String, Object> headers = new HashMap<>(published.getMessageProperties().getHeaders());
        headers.put("contentType", published.getMessageProperties().getContentType());
        // Added by the publisher's wait for the broker's confirm, not part of the message
        headers.remove("spring_returned_message_correlation");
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
    void deleteSkill_alreadyGone_publishesAgain() {
        UUID skillId = skills.createSkill("deleted twice").id();

        skills.deleteSkill(skillId);
        skills.deleteSkill(skillId);

        assertThat(rabbitTemplate.receive(QUEUE, 10_000)).isNotNull();
        assertThat(rabbitTemplate.receive(QUEUE, 10_000)).isNotNull();
        assertThat(rabbitTemplate.receive(MATCHING_QUEUE, 10_000)).isNotNull();
        assertThat(rabbitTemplate.receive(MATCHING_QUEUE, 10_000)).isNotNull();
    }

    @Test
    void rejectSkill_publishesEachTimeAndApproveSkillNever() {
        UUID approved = skills.addSkill("approved quietly", UUID.randomUUID().toString()).id();
        UUID rejected = skills.addSkill("rejected twice", UUID.randomUUID().toString()).id();

        skills.approveSkill(approved, null, "admin");
        skills.rejectSkill(rejected, "admin");
        skills.rejectSkill(rejected, "admin");

        for (String queue : List.of(QUEUE, MATCHING_QUEUE)) {
            assertThat(deletedSkillId(queue)).isEqualTo(rejected);
            assertThat(deletedSkillId(queue)).isEqualTo(rejected);
            assertThat(rabbitTemplate.receive(queue, 500)).isNull();
        }
    }

    private UUID deletedSkillId(String queue) {
        Message published = rabbitTemplate.receive(queue, 10_000);
        assertThat(published).isNotNull();
        return UUID.fromString(JsonMapper.builder().build().readTree(published.getBody()).get("skillId").asString());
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
