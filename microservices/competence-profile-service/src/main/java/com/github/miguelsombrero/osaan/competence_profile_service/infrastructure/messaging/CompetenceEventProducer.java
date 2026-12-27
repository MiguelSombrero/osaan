package com.github.miguelsombrero.osaan.competence_profile_service.infrastructure.messaging;

import com.github.miguelsombrero.osaan.competence_profile_service.application.port.CompetenceEventPublisher;
import com.github.miguelsombrero.osaan.core.event.CompetenceRatedEvent;
import io.micrometer.tracing.Span;
import io.micrometer.tracing.Tracer;
import io.micrometer.tracing.propagation.Propagator;
import jakarta.annotation.PreDestroy;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.amqp.rabbit.connection.CorrelationData;
import org.springframework.amqp.support.AmqpHeaders;
import org.springframework.cloud.stream.function.StreamBridge;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.stereotype.Component;

import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Future;
import java.util.concurrent.SynchronousQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

@Slf4j
@Component
@RequiredArgsConstructor
class CompetenceEventProducer implements CompetenceEventPublisher {

    static final String BINDING = "competenceRated-out-0";
    private final ThreadPoolExecutor workers = new ThreadPoolExecutor(0, 16, 30, TimeUnit.SECONDS,
            new SynchronousQueue<>(), Thread.ofVirtual().factory());

    @PreDestroy
    void stop() {
        workers.shutdownNow();
    }

    private final StreamBridge streamBridge;
    private final Tracer tracer;
    private final Propagator propagator;

    @Override
    public void publishCompetenceRated(CompetenceRatedEvent event) {
        Map<String, Object> headers = new HashMap<>();
        Span currentSpan = tracer.currentSpan();
        if (currentSpan != null) {
            propagator.inject(currentSpan.context(), headers, Map::put);
        }
        CorrelationData correlation = new CorrelationData(event.eventId().toString());
        headers.put(AmqpHeaders.PUBLISH_CONFIRM_CORRELATION, correlation);
        // StreamBridge creates its producer span on the publishing thread.
        Future<?> publication = workers.submit(() -> {
            try (Tracer.SpanInScope scope = tracer.withSpan(currentSpan)) {
                send(event, headers, correlation);
            }
        });
        try {
            publication.get(2, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Interrupted while publishing", e);
        } catch (ExecutionException e) {
            throw new IllegalStateException(e.getCause().getMessage(), e.getCause());
        } catch (TimeoutException e) {
            throw new IllegalStateException("Broker did not confirm the competence event", e);
        } finally {
            publication.cancel(true);
        }
    }

    private void send(CompetenceRatedEvent event, Map<String, Object> headers, CorrelationData correlation) {
        boolean sent = streamBridge.send(BINDING, MessageBuilder.withPayload(event).copyHeaders(headers).build());
        if (!sent) {
            throw new IllegalStateException("Competence event was not sent to the broker");
        }
        awaitConfirm(correlation);
    }

    private void awaitConfirm(CorrelationData correlation) {
        try {
            CorrelationData.Confirm confirm = correlation.getFuture().get();
            if (!confirm.ack()) {
                throw new IllegalStateException("Broker rejected the competence event: " + confirm.reason());
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Interrupted while waiting for the broker's confirm", e);
        } catch (ExecutionException e) {
            throw new IllegalStateException("Broker did not confirm the competence event", e);
        }
    }
}
