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
 * The example {@link SkillDeletedEvent} message that the producer and the consumer agree on, as
 * {@link CompetenceRatedEventExample} is for the rated event.
 */
public record SkillDeletedEventExample(Map<String, String> headers, JsonNode payload) {

    public static final String DESTINATION = "skill.deleted.queue";

    private static final String RESOURCE = "/messages/skill-deleted-event.json";

    public static SkillDeletedEventExample load() {
        try (InputStream json = Objects.requireNonNull(
                SkillDeletedEventExample.class.getResourceAsStream(RESOURCE), RESOURCE)) {
            return JsonMapper.builder().build().readValue(json, SkillDeletedEventExample.class);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    public byte[] payloadBytes() {
        return payload.toString().getBytes(StandardCharsets.UTF_8);
    }
}
