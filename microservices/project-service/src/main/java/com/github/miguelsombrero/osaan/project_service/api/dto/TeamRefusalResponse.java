package com.github.miguelsombrero.osaan.project_service.api.dto;

import java.util.UUID;

/** One entry of the refusals a team-refused problem lists. */
public record TeamRefusalResponse(UUID employeeId, String problem, int free) {
}
