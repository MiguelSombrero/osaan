package com.github.miguelsombrero.osaan.competence_matching_service.infrastructure.messaging;

import com.github.miguelsombrero.osaan.competence_matching_service.application.port.NotificationPort;
import com.github.miguelsombrero.osaan.competence_matching_service.application.port.ProcessCompetenceRatedPort;
import com.github.miguelsombrero.osaan.competence_matching_service.application.port.ProcessSkillDeletedPort;
import com.github.miguelsombrero.osaan.core.event.CompetenceRatedEvent;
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
public class CompetenceEventConsumerConfig {

    private final ProcessCompetenceRatedPort processCompetenceRatedPort;
    private final ProcessSkillDeletedPort processSkillDeletedPort;
    private final NotificationPort notificationPort;
    private final Tracer tracer;
    private final Propagator propagator;

    @Bean
    public Consumer<Message<CompetenceRatedEvent>> competenceRated() {
        return message -> inSpan("competenceRated process", message, () -> {
            log.debug("Consuming competenceRatedEvent {}", message.getPayload().eventId());
            processCompetenceRatedPort.processEvent(message.getPayload());
        });
    }

    @Bean
    public Consumer<Message<SkillDeletedEvent>> skillDeleted() {
        return message -> inSpan("skillDeleted process", message, () -> {
            log.debug("Consuming skillDeletedEvent: {}", message.getPayload());
            processSkillDeletedPort.processEvent(message.getPayload());
        });
    }

    @Bean
    public Consumer<Message<NotificationMessage>> skillNotification() {
        return message -> inSpan("skillNotification process", message, () -> {
            NotificationMessage notification = message.getPayload();
            notificationPort.sendNotification(notification.recipient(), notification.event(), notification.matches());
        });
    }

    private void inSpan(String name, Message<?> message, Runnable processing) {
        Span span = propagator
                .extract(message.getHeaders(), (headers, key) -> headers.get(key, String.class))
                .name(name)
                .start();
        try (Tracer.SpanInScope ignored = tracer.withSpan(span)) {
            processing.run();
        } catch (RuntimeException e) {
            span.error(e);
            throw e;
        } finally {
            span.end();
        }
    }
}
