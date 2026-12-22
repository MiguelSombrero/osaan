package com.github.miguelsombrero.osaan.project_service.domain;

import java.util.List;
import java.util.UUID;

/** A competence a project still needs. */
public record Demand(UUID id, DemandTerms terms) {

    public static final int MAX_PER_PROJECT = 10;

    /** Refuses the terms when the project's demands leave no room for them. */
    public static void requireRoomFor(List<Demand> existing, DemandTerms terms) {
        if (existing.stream().anyMatch(demand -> demand.terms().equals(terms))) {
            throw new DuplicateDemandException();
        }
        if (existing.size() >= MAX_PER_PROJECT) {
            throw new DemandLimitReachedException();
        }
    }
}
