package com.github.miguelsombrero.osaan.competence_matching_service.infrastructure.messaging;

import com.github.miguelsombrero.osaan.competence_matching_service.application.model.MatchedSubscription;
import com.github.miguelsombrero.osaan.core.event.CompetenceRatedEvent;

import java.util.List;

record NotificationMessage(String recipient, CompetenceRatedEvent event, List<MatchedSubscription> matches) {
}
