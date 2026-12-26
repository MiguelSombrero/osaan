package com.github.miguelsombrero.osaan.competence_profile_service.infrastructure.messaging;

import com.github.miguelsombrero.osaan.competence_profile_service.RabbitMqTestcontainersConfiguration;
import com.github.miguelsombrero.osaan.competence_profile_service.StubHttpServer;
import com.github.miguelsombrero.osaan.competence_profile_service.TestcontainersConfiguration;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.ManageOwnProfilePort;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.Competence;
import com.github.miguelsombrero.osaan.core.event.CompetenceRatedEventExample;
import com.github.miguelsombrero.osaan.core.security.AuthenticatedUser;
import io.micrometer.tracing.CurrentTraceContext;
import io.micrometer.tracing.TraceContext;
import io.micrometer.tracing.Tracer;
import org.junit.jupiter.api.Test;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static java.time.temporal.ChronoUnit.MINUTES;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

@SpringBootTest(properties = {
        "app.auth.disabled=true",
        "management.tracing.export.otlp.enabled=false"
})
@Import({TestcontainersConfiguration.class, RabbitMqTestcontainersConfiguration.class})
class CompetenceRatedEventProducerIT {

    private static final StubHttpServer SERVICES = new StubHttpServer();
    private static final CompetenceRatedEventExample EXAMPLE = CompetenceRatedEventExample.load();
    // The queue of the consumer's group, which the producer declares
    private static final String GROUP_QUEUE = CompetenceRatedEventExample.DESTINATION + ".competence-matching-service";

    @DynamicPropertySource
    static void stubbedServices(DynamicPropertyRegistry registry) {
        registry.add("employee.service.url", SERVICES::url);
        registry.add("skill.service.url", SERVICES::url);
    }

    @Autowired
    private ManageOwnProfilePort ownProfile;

    @Autowired
    private RabbitTemplate rabbitTemplate;

    @Autowired
    private Tracer tracer;

    @Test
    void saveCompetences_publishesTheExampleMessage() {
        // The data of the example message, as the other services would answer it
        UUID employeeId = UUID.fromString(EXAMPLE.payload().get("employeeId").asString());
        UUID skillId = UUID.fromString(EXAMPLE.payload().get("changes").get(0).get("skillId").asString());
        SERVICES.stub("GET", "/v1/employees/anna-subject", 200, """
                {"id":"%s","firstName":"Anna","lastName":"Korhonen",\
                "email":"anna.korhonen@example.com","keycloakId":"anna-subject"}""".formatted(employeeId));
        // Anna's other skill in the example, which the event lists with her Java
        UUID dockerId = UUID.fromString(EXAMPLE.payload().get("skills").get(0).get("skillId").asString());
        SERVICES.stub("GET", "/v1/skills/by-ids", 200, """
                {"skills":[{"id":"%s","name":"Java"},{"id":"%s","name":"Docker"}],"page":0,"size":100,\
                "totalElements":2,"totalPages":1,"first":true,"last":true}""".formatted(skillId, dockerId));
        AuthenticatedUser anna = new AuthenticatedUser(
                "anna-subject", "Anna", "Korhonen", "anna.korhonen@example.com");

        // The consumer has not run here: the producer declares its queue, or the events are dropped
        // Run inside the trace of the example, as a request carrying its traceparent would
        try (CurrentTraceContext.Scope ignored = tracer.currentTraceContext().newScope(exampleTrace())) {
            ownProfile.saveCompetences(anna, List.of(new Competence(null, null, dockerId, 3)));
            ownProfile.saveCompetences(anna, List.of(new Competence(null, null, skillId, 2)));
            ownProfile.saveCompetences(anna, List.of(new Competence(null, null, skillId, 4)));
        }

        assertThat(rabbitTemplate.receive(GROUP_QUEUE, 10_000)).isNotNull();
        assertThat(rabbitTemplate.receive(GROUP_QUEUE, 10_000)).isNotNull();
        Message published = rabbitTemplate.receive(GROUP_QUEUE, 10_000);
        assertThat(published).isNotNull();
        assertThat(rabbitTemplate.receive(GROUP_QUEUE)).isNull();
        // The id and the time are the publisher's: only their form is the contract
        ObjectNode payload = (ObjectNode) JsonMapper.builder().build().readTree(published.getBody());
        assertThat(UUID.fromString(payload.remove("eventId").asString())).isNotNull();
        assertThat(Instant.parse(payload.remove("ratedAt").asString())).isCloseTo(Instant.now(), within(1, MINUTES));
        ObjectNode expected = (ObjectNode) EXAMPLE.payload().deepCopy();
        expected.remove("eventId");
        expected.remove("ratedAt");
        assertThat(payload).isEqualTo(expected);
        Map<String, Object> headers = new HashMap<>(published.getMessageProperties().getHeaders());
        headers.put("contentType", published.getMessageProperties().getContentType());
        // Added by the publisher's wait for the broker's confirm, not part of the message
        headers.remove("spring_returned_message_correlation");
        assertThat(headers).containsOnlyKeys(EXAMPLE.headers().keySet().toArray(String[]::new));
        assertThat(headers.get("contentType")).isEqualTo(EXAMPLE.headers().get("contentType"));
        // Same trace as the example; publishing is a step of its own, so the span id is new
        String[] expectedTrace = EXAMPLE.headers().get("traceparent").split("-");
        assertThat(headers.get("traceparent").toString())
                .matches(String.join("-", expectedTrace[0], expectedTrace[1], "[0-9a-f]{16}", expectedTrace[3]));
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
