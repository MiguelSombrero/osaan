package com.github.miguelsombrero.osaan.project_service.application;

import com.github.miguelsombrero.osaan.project_service.domain.Project;

import java.util.Map;
import java.util.UUID;

public record StaffedProject(Project project, Map<UUID, Person> people) {
}
