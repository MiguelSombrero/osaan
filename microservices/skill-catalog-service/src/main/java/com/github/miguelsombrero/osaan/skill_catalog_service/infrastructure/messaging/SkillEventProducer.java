package com.github.miguelsombrero.osaan.skill_catalog_service.infrastructure.messaging;

import com.github.miguelsombrero.osaan.core.event.SkillDeletedEvent;
import com.github.miguelsombrero.osaan.skill_catalog_service.application.port.SkillEventPublisher;
import io.micrometer.tracing.Span;
import io.micrometer.tracing.Tracer;
import io.micrometer.tracing.propagation.Propagator;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.amqp.rabbit.connection.CorrelationData;
import org.springframework.amqp.support.AmqpHeaders;
import org.springframework.cloud.stream.function.StreamBridge;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.stereotype.Component;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

@Slf4j
@Component
@RequiredArgsConstructor
class SkillEventProducer implements SkillEventPublisher {

    static final String BINDING = "skillDeleted-out-0";
    private static final long CONFIRM_TIMEOUT_SECONDS = 10;

    private final StreamBridge streamBridge;
    private final Tracer tracer;
    private final Propagator propagator;

    /**
     * Returns only once the broker has confirmed the event. Otherwise it throws, so that the
     * delete fails and is repeated, rather than leaving competences behind unnoticed.
     */
    @Override
    public void publishSkillDeletedEvent(SkillDeletedEvent event) {
        Map<String, Object> headers = new HashMap<>();
        Span currentSpan = tracer.currentSpan();
        if (currentSpan != null) {
            propagator.inject(currentSpan.context(), headers, Map::put);
        }
        CorrelationData correlation = new CorrelationData(UUID.randomUUID().toString());
        headers.put(AmqpHeaders.PUBLISH_CONFIRM_CORRELATION, correlation);
        log.debug("Publishing SkillDeletedEvent for skill: {}", event.skillId());

        boolean sent = streamBridge.send(BINDING, MessageBuilder.withPayload(event).copyHeaders(headers).build());
        if (!sent) {
            throw new IllegalStateException("Skill deleted event was not sent to the broker");
        }
        awaitConfirm(correlation);
    }

    private void awaitConfirm(CorrelationData correlation) {
        try {
            CorrelationData.Confirm confirm = correlation.getFuture().get(CONFIRM_TIMEOUT_SECONDS, TimeUnit.SECONDS);
            if (!confirm.ack()) {
                throw new IllegalStateException("Broker rejected the skill deleted event: " + confirm.reason());
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Interrupted while waiting for the broker's confirm", e);
        } catch (ExecutionException | TimeoutException e) {
            throw new IllegalStateException("Broker did not confirm the skill deleted event", e);
        }
    }
}
