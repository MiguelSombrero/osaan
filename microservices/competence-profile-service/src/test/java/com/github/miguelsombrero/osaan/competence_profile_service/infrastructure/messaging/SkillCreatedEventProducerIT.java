package com.github.miguelsombrero.osaan.competence_profile_service.infrastructure.messaging;

import com.github.miguelsombrero.osaan.competence_profile_service.RabbitMqTestcontainersConfiguration;
import com.github.miguelsombrero.osaan.competence_profile_service.StubHttpServer;
import com.github.miguelsombrero.osaan.competence_profile_service.TestcontainersConfiguration;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.ManageCompetencesPort;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.Competence;
import com.github.miguelsombrero.osaan.core.event.SkillCreatedEventExample;
import com.github.miguelsombrero.osaan.core.security.AuthenticatedUser;
import io.micrometer.tracing.CurrentTraceContext;
import io.micrometer.tracing.TraceContext;
import io.micrometer.tracing.Tracer;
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
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.json.JsonMapper;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(properties = {
        "app.auth.disabled=true",
        "management.tracing.export.zipkin.enabled=false"
})
@Import({TestcontainersConfiguration.class, RabbitMqTestcontainersConfiguration.class})
class SkillCreatedEventProducerIT {

    private static final StubHttpServer SERVICES = new StubHttpServer();
    private static final SkillCreatedEventExample EXAMPLE = SkillCreatedEventExample.load();

    @DynamicPropertySource
    static void stubbedServices(DynamicPropertyRegistry registry) {
        registry.add("employee.service.url", SERVICES::url);
        registry.add("skill.service.url", SERVICES::url);
    }

    @Autowired
    private ManageCompetencesPort competences;

    @Autowired
    private AmqpAdmin amqpAdmin;

    @Autowired
    private RabbitTemplate rabbitTemplate;

    @Autowired
    private Tracer tracer;

    @Test
    void addingACompetencePublishesTheExampleMessage() {
        // The data of the example message, as the other services would answer it
        UUID employeeId = UUID.randomUUID();
        UUID skillId = UUID.randomUUID();
        SERVICES.stub("GET", "/v1/employees/anna-subject", 200, """
                {"id":"%s","firstName":"Anna","lastName":"Korhonen",\
                "email":"anna.korhonen@example.com","keycloakId":"anna-subject"}""".formatted(employeeId));
        SERVICES.stub("GET", "/v1/skills/" + skillId, 200, """
                {"id":"%s","name":"Java"}""".formatted(skillId));
        AuthenticatedUser anna = new AuthenticatedUser(
                "anna-subject", "Anna", "Korhonen", "anna.korhonen@example.com");
        Queue queue = listenOnTheDestination();

        // Run inside the trace of the example, as a request carrying its traceparent would
        try (CurrentTraceContext.Scope ignored = tracer.currentTraceContext().newScope(exampleTrace())) {
            competences.saveCompetences(anna, List.of(new Competence(null, null, skillId, 4)));
        }

        Message published = rabbitTemplate.receive(queue.getName(), 10_000);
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

    private Queue listenOnTheDestination() {
        TopicExchange destination = new TopicExchange(SkillCreatedEventExample.DESTINATION);
        // Durable: RabbitMQ 4.3 refuses a transient queue unless it is exclusive
        Queue queue = new Queue("producer-it");
        amqpAdmin.declareExchange(destination);
        amqpAdmin.declareQueue(queue);
        amqpAdmin.declareBinding(BindingBuilder.bind(queue).to(destination).with("#"));
        return queue;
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
