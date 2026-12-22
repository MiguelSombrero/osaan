package com.github.miguelsombrero.osaan.project_service.domain;

import java.util.Map;
import java.util.UUID;

/**
 * Someone who can be in a team: their ratings by skill, and the percentage of their time that no
 * allocation takes.
 */
public record Candidate(UUID id, String firstName, String lastName, int free, Map<UUID, Integer> ratings) {

    public static final int LEAST_FREE = 10;
}
