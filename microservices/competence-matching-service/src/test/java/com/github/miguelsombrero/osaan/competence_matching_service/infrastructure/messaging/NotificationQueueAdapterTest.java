package com.github.miguelsombrero.osaan.competence_matching_service.infrastructure.messaging;

import com.github.miguelsombrero.osaan.competence_matching_service.application.model.MatchedSubscription;
import com.github.miguelsombrero.osaan.core.event.CompetenceRatedEvent;
import io.micrometer.tracing.Tracer;
import io.micrometer.tracing.propagation.Propagator;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.amqp.rabbit.connection.CorrelationData;
import org.springframework.amqp.support.AmqpHeaders;
import org.springframework.cloud.stream.function.StreamBridge;
import org.springframework.messaging.Message;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class NotificationQueueAdapterTest {

    private static final CompetenceRatedEvent EVENT =
            CompetenceRatedEvent.read(UUID.randomUUID(), Instant.now(), UUID.randomUUID(),
                    "John", "Doe", "john@example.com", null, null, UUID.randomUUID(), "Python", 2, 3);
    private static final List<MatchedSubscription> MATCHES =
            List.of(new MatchedSubscription(List.of(new MatchedSubscription.MetCondition("Python", 3, 3))));

    @Mock
    private StreamBridge streamBridge;

    @Mock
    private Tracer tracer;

    @Mock
    private Propagator propagator;

    @InjectMocks
    private NotificationQueueAdapter adapter;

    @Test
    void queueNotification_publishesTheRecipientAndTheEvent() {
        brokerAnswers(true);

        adapter.queueNotification("a@example.com", EVENT, MATCHES);

        ArgumentCaptor<Message<NotificationMessage>> published = ArgumentCaptor.captor();
        verify(streamBridge).send(eq(NotificationQueueAdapter.BINDING), published.capture());
        assertThat(published.getValue().getPayload())
                .isEqualTo(new NotificationMessage("a@example.com", EVENT, MATCHES));
    }

    @Test
    void queueNotification_brokerRejectsTheMessage_throws() {
        brokerAnswers(false);

        assertThatThrownBy(() -> adapter.queueNotification("a@example.com", EVENT, MATCHES))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("rejected");
    }

    @Test
    void queueNotification_messageNotSent_throws() {
        when(streamBridge.send(eq(NotificationQueueAdapter.BINDING), any())).thenReturn(false);

        assertThatThrownBy(() -> adapter.queueNotification("a@example.com", EVENT, MATCHES))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("not sent");
    }

    private void brokerAnswers(boolean ack) {
        when(streamBridge.send(eq(NotificationQueueAdapter.BINDING), any())).thenAnswer(invocation -> {
            Message<?> message = invocation.getArgument(1);
            message.getHeaders().get(AmqpHeaders.PUBLISH_CONFIRM_CORRELATION, CorrelationData.class)
                    .getFuture()
                    .complete(new CorrelationData.Confirm(ack, ack ? null : "queue full"));
            return true;
        });
    }
}
