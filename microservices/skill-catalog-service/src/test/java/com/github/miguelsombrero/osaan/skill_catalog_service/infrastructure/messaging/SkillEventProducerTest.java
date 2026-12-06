package com.github.miguelsombrero.osaan.skill_catalog_service.infrastructure.messaging;

import com.github.miguelsombrero.osaan.core.event.SkillDeletedEvent;
import io.micrometer.tracing.Tracer;
import io.micrometer.tracing.propagation.Propagator;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.amqp.rabbit.connection.CorrelationData;
import org.springframework.amqp.support.AmqpHeaders;
import org.springframework.cloud.stream.function.StreamBridge;
import org.springframework.messaging.Message;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

// What the broker's confirm means is only visible with a mocked broker; the IT covers the message
@ExtendWith(MockitoExtension.class)
class SkillEventProducerTest {

    private static final SkillDeletedEvent EVENT = new SkillDeletedEvent(UUID.randomUUID());

    @Mock
    private StreamBridge streamBridge;

    @Mock
    private Tracer tracer;

    @Mock
    private Propagator propagator;

    @InjectMocks
    private SkillEventProducer producer;

    @Test
    void publishSkillDeletedEvent_brokerConfirms_returns() {
        brokerAnswers(true);

        assertThatCode(() -> producer.publishSkillDeletedEvent(EVENT)).doesNotThrowAnyException();
    }

    @Test
    void publishSkillDeletedEvent_brokerRejectsTheMessage_throws() {
        brokerAnswers(false);

        assertThatThrownBy(() -> producer.publishSkillDeletedEvent(EVENT))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("rejected");
    }

    @Test
    void publishSkillDeletedEvent_messageNotSent_throws() {
        when(streamBridge.send(eq(SkillEventProducer.BINDING), any())).thenReturn(false);

        assertThatThrownBy(() -> producer.publishSkillDeletedEvent(EVENT))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("not sent");
    }

    private void brokerAnswers(boolean ack) {
        when(streamBridge.send(eq(SkillEventProducer.BINDING), any())).thenAnswer(invocation -> {
            Message<?> message = invocation.getArgument(1);
            message.getHeaders().get(AmqpHeaders.PUBLISH_CONFIRM_CORRELATION, CorrelationData.class)
                    .getFuture()
                    .complete(new CorrelationData.Confirm(ack, ack ? null : "queue full"));
            return true;
        });
    }
}
