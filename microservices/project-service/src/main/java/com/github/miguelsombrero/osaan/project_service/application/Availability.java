package com.github.miguelsombrero.osaan.project_service.application;

import java.util.UUID;

/** What a person has left of 100% over all projects, with no word of which projects or whose. */
public record Availability(UUID employeeId, int free) {
}
