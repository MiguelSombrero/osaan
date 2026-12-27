package com.github.miguelsombrero.osaan.competence_matching_service.infrastructure.messaging;

import com.github.miguelsombrero.osaan.competence_matching_service.application.model.MatchedSubscription;
import com.github.miguelsombrero.osaan.competence_matching_service.application.port.NotificationPort;
import com.github.miguelsombrero.osaan.competence_matching_service.application.port.ProcessCompetenceRatedPort;
import com.github.miguelsombrero.osaan.core.event.CompetenceRatedEvent;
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

import java.time.Instant;
import java.util.List;
import java.util.UUID;


import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CompetenceEventConsumerConfigTest {

    @Mock
    private ProcessCompetenceRatedPort processCompetenceRatedPort;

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
    private CompetenceEventConsumerConfig consumerConfig;

    private static final CompetenceRatedEvent EVENT = CompetenceRatedEvent.read(UUID.randomUUID(), Instant.now(), UUID.randomUUID(),
                    "John", "Doe", "john@example.com", null, null, UUID.randomUUID(), "Python", 2, 3);
    private static final List<MatchedSubscription> MATCHES =
            List.of(new MatchedSubscription(List.of(new MatchedSubscription.MetCondition("Python", 3, 3))));

    @BeforeEach
    void startSpan() {
        when(propagator.extract(any(), any())).thenReturn(spanBuilder);
        when(spanBuilder.name(any())).thenReturn(spanBuilder);
        when(spanBuilder.start()).thenReturn(span);
        when(tracer.withSpan(span)).thenReturn(spanInScope);
    }

    @Test
    void competenceRated_callsProcessEvent_andEndsSpan() {
        consumerConfig.competenceRated().accept(MessageBuilder.withPayload(EVENT).build());

        verify(processCompetenceRatedPort).processEvent(EVENT);
        verify(span).end();
        verifyNoMoreInteractions(span);
    }

    @Test
    void competenceRated_processEventThrows_tagsErrorAndEndsSpan() {
        RuntimeException cause = new RuntimeException("processing failed");
        doThrow(cause).when(processCompetenceRatedPort).processEvent(any());

        assertThatThrownBy(() -> consumerConfig.competenceRated().accept(MessageBuilder.withPayload(EVENT).build()))
                .isSameAs(cause);

        verify(span).error(cause);
        verify(span).end();
    }

    @Test
    void skillNotification_sendsTheEventToTheRecipient_andEndsSpan() {
        consumerConfig.skillNotification()
                .accept(MessageBuilder.withPayload(new NotificationMessage("a@example.com", EVENT, MATCHES)).build());

        verify(notificationPort).sendNotification("a@example.com", EVENT, MATCHES);
        verify(span).end();
        verifyNoMoreInteractions(span);
    }
}
