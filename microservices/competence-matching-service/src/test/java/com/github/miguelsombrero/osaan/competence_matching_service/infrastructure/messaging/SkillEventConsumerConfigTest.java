package com.github.miguelsombrero.osaan.competence_matching_service.infrastructure.messaging;

import com.github.miguelsombrero.osaan.competence_matching_service.application.port.NotificationPort;
import com.github.miguelsombrero.osaan.competence_matching_service.application.port.ProcessSkillEventPort;
import com.github.miguelsombrero.osaan.core.event.SkillCreatedEvent;
import io.micrometer.tracing.Span;
import io.micrometer.tracing.Tracer;
import io.micrometer.tracing.propagation.Propagator;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.messaging.support.MessageBuilder;


import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class SkillEventConsumerConfigTest {

    @Mock
    private ProcessSkillEventPort processSkillEventPort;

    @Mock
    private NotificationPort notificationPort;

    @Mock
    private Tracer tracer;

    @Mock
    private Propagator propagator;

    @Mock
    private Span span;

    @Mock
    private Span.Builder spanBuilder;

    @Mock
    private Tracer.SpanInScope spanInScope;

    @InjectMocks
    private SkillEventConsumerConfig consumerConfig;

    private static final SkillCreatedEvent EVENT = new SkillCreatedEvent("Python", 3, "John", "Doe", "john@example.com");

    @BeforeEach
    void startSpan() {
        when(propagator.extract(any(), any())).thenReturn(spanBuilder);
        when(spanBuilder.name(any())).thenReturn(spanBuilder);
        when(spanBuilder.start()).thenReturn(span);
        when(tracer.withSpan(span)).thenReturn(spanInScope);
    }

    @Test
    void skillCreated_callsProcessEvent_andEndsSpan() {
        consumerConfig.skillCreated().accept(MessageBuilder.withPayload(EVENT).build());

        verify(processSkillEventPort).processEvent(EVENT);
        verify(span).end();
        verifyNoMoreInteractions(span);
    }

    @Test
    void skillCreated_tagsErrorAndEndsSpan_whenProcessEventThrows() {
        RuntimeException cause = new RuntimeException("processing failed");
        doThrow(cause).when(processSkillEventPort).processEvent(any());

        assertThatThrownBy(() -> consumerConfig.skillCreated().accept(MessageBuilder.withPayload(EVENT).build()))
                .isSameAs(cause);

        verify(span).error(cause);
        verify(span).end();
    }

    @Test
    void skillNotification_sendsTheEventToTheRecipient_andEndsSpan() {
        consumerConfig.skillNotification()
                .accept(MessageBuilder.withPayload(new NotificationMessage("a@example.com", EVENT)).build());

        verify(notificationPort).sendNotification("a@example.com", EVENT);
        verify(span).end();
        verifyNoMoreInteractions(span);
    }
}
