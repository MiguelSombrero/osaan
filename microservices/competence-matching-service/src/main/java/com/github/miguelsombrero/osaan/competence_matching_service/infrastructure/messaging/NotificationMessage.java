package com.github.miguelsombrero.osaan.competence_matching_service.infrastructure.messaging;

import com.github.miguelsombrero.osaan.core.event.CompetenceRatedEvent;

record NotificationMessage(String recipient, CompetenceRatedEvent event) {
}
