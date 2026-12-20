package com.github.miguelsombrero.osaan.project_service.api.controller;

import com.github.miguelsombrero.osaan.core.exception.ForbiddenException;
import com.github.miguelsombrero.osaan.core.security.AuthenticatedUser;

final class Callers {

    private Callers() {
    }

    static String ownerSubject(AuthenticatedUser caller) {
        String subject = caller.keycloakId();
        if (subject == null || subject.isBlank()) {
            throw new ForbiddenException("The token has no subject");
        }
        return subject;
    }
}
