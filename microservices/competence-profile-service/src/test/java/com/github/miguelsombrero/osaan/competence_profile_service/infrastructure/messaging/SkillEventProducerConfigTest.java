package com.github.miguelsombrero.osaan.competence_profile_service.infrastructure.messaging;

import com.github.miguelsombrero.osaan.core.event.SkillCreatedEvent;
import io.micrometer.tracing.Tracer;
import io.micrometer.tracing.propagation.Propagator;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.cloud.stream.function.StreamBridge;
import org.springframework.messaging.Message;


import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class SkillEventProducerConfigTest {

    @Mock
    private StreamBridge streamBridge;

    @Mock
    private Tracer tracer;

    @Mock
    private Propagator propagator;

    @InjectMocks
    private SkillEventProducerConfig producer;

    private static final SkillCreatedEvent EVENT = new SkillCreatedEvent("Python", 3, "John", "Doe", "john@example.com");

    @Test
    void publishSkillCreatedEvent_sendsMessage_whenNoActiveSpan() {
        when(tracer.currentSpan()).thenReturn(null);

        producer.publishSkillCreatedEvent(EVENT);

        verify(streamBridge).send(eq("skillCreated-out-0"), any(Message.class));
        verifyNoInteractions(propagator);
    }
}
