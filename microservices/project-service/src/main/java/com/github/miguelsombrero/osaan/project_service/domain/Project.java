package com.github.miguelsombrero.osaan.project_service.domain;

import java.util.UUID;

public record Project(UUID id, String ownerSubject, ProjectDetails details) {
}
