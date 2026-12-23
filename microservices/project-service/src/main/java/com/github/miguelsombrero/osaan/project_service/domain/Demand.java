package com.github.miguelsombrero.osaan.project_service.domain;

import java.util.UUID;

/** The competences a project still needs. A project has at most one, and saving makes a new one. */
public record Demand(UUID id, DemandTerms terms) {
}
