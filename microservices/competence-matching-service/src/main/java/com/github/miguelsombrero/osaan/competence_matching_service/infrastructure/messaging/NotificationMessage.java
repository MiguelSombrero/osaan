package com.github.miguelsombrero.osaan.competence_matching_service.infrastructure.messaging;

import com.github.miguelsombrero.osaan.core.event.SkillCreatedEvent;

record NotificationMessage(String recipient, SkillCreatedEvent event) {
}
