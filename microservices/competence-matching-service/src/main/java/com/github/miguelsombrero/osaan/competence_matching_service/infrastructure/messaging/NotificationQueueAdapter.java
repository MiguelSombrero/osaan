package com.github.miguelsombrero.osaan.competence_matching_service.infrastructure.messaging;

import com.github.miguelsombrero.osaan.competence_matching_service.application.port.NotificationQueuePort;
import com.github.miguelsombrero.osaan.competence_matching_service.application.model.MatchedSubscription;
import com.github.miguelsombrero.osaan.core.event.CompetenceRatedEvent;
import io.micrometer.tracing.Span;
import io.micrometer.tracing.Tracer;
import io.micrometer.tracing.propagation.Propagator;
import lombok.RequiredArgsConstructor;
import org.springframework.amqp.rabbit.connection.CorrelationData;
import org.springframework.amqp.support.AmqpHeaders;
import org.springframework.cloud.stream.function.StreamBridge;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.stereotype.Component;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

@Component
@RequiredArgsConstructor
public class NotificationQueueAdapter implements NotificationQueuePort {

    static final String BINDING = "skillNotification-out-0";
    private static final long CONFIRM_TIMEOUT_SECONDS = 10;

    private final StreamBridge streamBridge;
    private final Tracer tracer;
    private final Propagator propagator;

    /**
     * Returns only once the broker has confirmed the message. Otherwise it throws,
     * so that the event being processed is retried instead of acknowledged.
     */
    @Override
    public void queueNotification(String to, CompetenceRatedEvent event, List<MatchedSubscription> matches) {
        Map<String, Object> headers = new HashMap<>();
        Span currentSpan = tracer.currentSpan();
        if (currentSpan != null) {
            propagator.inject(currentSpan.context(), headers, Map::put);
        }
        CorrelationData correlation = new CorrelationData(UUID.randomUUID().toString());
        headers.put(AmqpHeaders.PUBLISH_CONFIRM_CORRELATION, correlation);

        boolean sent = streamBridge.send(BINDING,
                MessageBuilder.withPayload(new NotificationMessage(to, event, matches)).copyHeaders(headers).build());
        if (!sent) {
            throw new IllegalStateException("Notification was not sent to the broker");
        }
        awaitConfirm(correlation);
    }

    private void awaitConfirm(CorrelationData correlation) {
        try {
            CorrelationData.Confirm confirm = correlation.getFuture().get(CONFIRM_TIMEOUT_SECONDS, TimeUnit.SECONDS);
            if (!confirm.ack()) {
                throw new IllegalStateException("Broker rejected the notification: " + confirm.reason());
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Interrupted while waiting for the broker's confirm", e);
        } catch (ExecutionException | TimeoutException e) {
            throw new IllegalStateException("Broker did not confirm the notification", e);
        }
    }
}
