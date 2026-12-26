package com.github.miguelsombrero.osaan.competence_profile_service.infrastructure.messaging;

import com.github.miguelsombrero.osaan.core.event.CompetenceRatedEvent;
import io.micrometer.tracing.Tracer;
import io.micrometer.tracing.propagation.Propagator;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.amqp.rabbit.connection.CorrelationData;
import org.springframework.amqp.support.AmqpHeaders;
import org.springframework.cloud.stream.function.StreamBridge;
import org.springframework.messaging.Message;

import java.time.Instant;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

// What the broker's confirm means is only visible with a mocked broker; the IT covers the message
@ExtendWith(MockitoExtension.class)
class CompetenceEventProducerTest {

    private static final CompetenceRatedEvent EVENT = CompetenceRatedEvent.read(
            UUID.randomUUID(), Instant.now(), UUID.randomUUID(), "John", "Doe", "john@example.com",
            null, null, UUID.randomUUID(), "Python", null, 3);

    @Mock
    private StreamBridge streamBridge;

    @Mock
    private Tracer tracer;

    @Mock
    private Propagator propagator;

    @InjectMocks
    private CompetenceEventProducer producer;

    @Test
    void publishCompetenceRated_brokerConfirms_returns() {
        brokerAnswers(true);

        assertThatCode(() -> producer.publishCompetenceRated(EVENT)).doesNotThrowAnyException();
    }

    @Test
    void publishCompetenceRated_brokerRejectsTheMessage_throws() {
        brokerAnswers(false);

        assertThatThrownBy(() -> producer.publishCompetenceRated(EVENT))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("rejected");
    }

    @Test
    void publishCompetenceRated_messageNotSent_throws() {
        when(streamBridge.send(eq(CompetenceEventProducer.BINDING), any())).thenReturn(false);

        assertThatThrownBy(() -> producer.publishCompetenceRated(EVENT))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("not sent");
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void publishCompetenceRated_sendOrConfirmationStalls_reportsLossWithinThreeSeconds(boolean connecting) {
        when(streamBridge.send(eq(CompetenceEventProducer.BINDING), any())).thenAnswer(invocation -> {
            if (connecting) {
                new java.util.concurrent.CountDownLatch(1).await();
            }
            return true;
        });

        org.junit.jupiter.api.Assertions.assertTimeoutPreemptively(java.time.Duration.ofSeconds(3), () -> {
            assertThatThrownBy(() -> producer.publishCompetenceRated(EVENT))
                    .isInstanceOf(IllegalStateException.class)
                    .hasMessageContaining("did not confirm");
        });
    }

    private void brokerAnswers(boolean ack) {
        when(streamBridge.send(eq(CompetenceEventProducer.BINDING), any())).thenAnswer(invocation -> {
            Message<?> message = invocation.getArgument(1);
            message.getHeaders().get(AmqpHeaders.PUBLISH_CONFIRM_CORRELATION, CorrelationData.class)
                    .getFuture()
                    .complete(new CorrelationData.Confirm(ack, ack ? null : "queue full"));
            return true;
        });
    }
}
