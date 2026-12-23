package com.github.miguelsombrero.osaan.project_service.domain;

import java.util.UUID;

/** Why one person of a team cannot be taken in, and how much of their time is free outside the project. */
public record TeamRefusal(UUID employeeId, Reason reason, int free) {

    public enum Reason { ALREADY_IN_PROJECT, CAPACITY_EXCEEDED }
}
