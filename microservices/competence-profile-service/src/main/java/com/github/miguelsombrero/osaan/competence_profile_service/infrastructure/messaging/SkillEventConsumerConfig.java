package com.github.miguelsombrero.osaan.competence_profile_service.infrastructure.messaging;

import com.github.miguelsombrero.osaan.competence_profile_service.application.port.ManageCompetencesPort;
import com.github.miguelsombrero.osaan.core.event.SkillDeletedEvent;
import io.micrometer.tracing.Span;
import io.micrometer.tracing.Tracer;
import io.micrometer.tracing.propagation.Propagator;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.Message;

import java.util.function.Consumer;

@Slf4j
@Configuration
@RequiredArgsConstructor
public class SkillEventConsumerConfig {

    private final ManageCompetencesPort competences;
    private final Tracer tracer;
    private final Propagator propagator;

    @Bean
    public Consumer<Message<SkillDeletedEvent>> skillDeleted() {
        return message -> {
            // Continues the trace of the request that deleted the skill
            Span span = propagator
                    .extract(message.getHeaders(), (headers, key) -> headers.get(key, String.class))
                    .name("skillDeleted process")
                    .start();
            try (Tracer.SpanInScope ignored = tracer.withSpan(span)) {
                log.debug("Consuming skillDeletedEvent: {}", message.getPayload());
                competences.removeCompetencesOfSkill(message.getPayload().skillId());
            } catch (RuntimeException e) {
                span.error(e);
                throw e;
            } finally {
                span.end();
            }
        };
    }
}
