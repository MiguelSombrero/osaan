package com.github.miguelsombrero.osaan.core.event;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.Objects;

/**
 * The example {@link SkillCreatedEvent} message that the producer and the consumer agree on.
 * The producer must put it on the destination and the consumer must handle it, so a change to
 * the message fails a test until both sides follow it.
 */
public record SkillCreatedEventExample(Map<String, String> headers, JsonNode payload) {

    public static final String DESTINATION = "skill.created.queue";

    private static final String RESOURCE = "/messages/skill-created-event.json";

    public static SkillCreatedEventExample load() {
        try (InputStream json = Objects.requireNonNull(
                SkillCreatedEventExample.class.getResourceAsStream(RESOURCE), RESOURCE)) {
            return JsonMapper.builder().build().readValue(json, SkillCreatedEventExample.class);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    public byte[] payloadBytes() {
        return payload.toString().getBytes(StandardCharsets.UTF_8);
    }
}
