package com.github.miguelsombrero.osaan.project_service.domain;

public record ProjectDetails(String name, String description) {

    public ProjectDetails {
        if (name == null) {
            throw new IllegalArgumentException("A project name is required");
        }
        name = name.strip();
        if (name.isEmpty() || name.codePointCount(0, name.length()) > 100) {
            throw new IllegalArgumentException("Project name must have 1–100 characters");
        }
        if (description != null && description.codePointCount(0, description.length()) > 500) {
            throw new IllegalArgumentException("Project description must have at most 500 characters");
        }
    }
}
