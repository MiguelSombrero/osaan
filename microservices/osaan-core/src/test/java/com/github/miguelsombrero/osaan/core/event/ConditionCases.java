package com.github.miguelsombrero.osaan.core.event;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.List;
import java.util.Map;
import java.util.Objects;

import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * Who meets which conditions, as one set of cases. The search (competence-profile-service) and the
 * subscription matcher (competence-matching-service) each run all of them, so the two cannot come to
 * disagree about who meets the conditions of a search that is also a subscription.
 */
public record ConditionCases(String name, List<Condition> conditions, Map<String, Integer> ratings, boolean meets) {

    /** A skill by a short key the test turns into an id of its own, and the lowest rating that meets it. */
    public record Condition(String skill, int minRating) {
    }

    private static final String RESOURCE = "/messages/condition-cases.json";

    public static List<ConditionCases> load() {
        try (InputStream json = Objects.requireNonNull(ConditionCases.class.getResourceAsStream(RESOURCE), RESOURCE)) {
            return JsonMapper.builder().build().readValue(json, new TypeReference<List<ConditionCases>>() { });
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    @Override
    public String toString() {
        return name;
    }
}
