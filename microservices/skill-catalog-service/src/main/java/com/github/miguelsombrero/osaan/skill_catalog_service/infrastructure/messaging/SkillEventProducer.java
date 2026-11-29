package com.github.miguelsombrero.osaan.skill_catalog_service.infrastructure.messaging;

import com.github.miguelsombrero.osaan.core.event.SkillDeletedEvent;
import com.github.miguelsombrero.osaan.skill_catalog_service.application.port.SkillEventPublisher;
import io.micrometer.tracing.Span;
import io.micrometer.tracing.Tracer;
import io.micrometer.tracing.propagation.Propagator;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.cloud.stream.function.StreamBridge;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.stereotype.Component;

import java.util.HashMap;
import java.util.Map;

@Slf4j
@Component
@RequiredArgsConstructor
class SkillEventProducer implements SkillEventPublisher {

    private final StreamBridge streamBridge;
    private final Tracer tracer;
    private final Propagator propagator;

    @Override
    public void publishSkillDeletedEvent(SkillDeletedEvent event) {
        Map<String, Object> traceHeaders = new HashMap<>();
        Span currentSpan = tracer.currentSpan();
        if (currentSpan != null) {
            propagator.inject(currentSpan.context(), traceHeaders, Map::put);
        }
        log.debug("Publishing SkillDeletedEvent for skill: {}", event.skillId());
        streamBridge.send("skillDeleted-out-0",
                MessageBuilder.withPayload(event).copyHeaders(traceHeaders).build());
    }
}
