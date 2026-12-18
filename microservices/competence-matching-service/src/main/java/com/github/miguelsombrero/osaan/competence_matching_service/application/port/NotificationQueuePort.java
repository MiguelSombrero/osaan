package com.github.miguelsombrero.osaan.competence_matching_service.application.port;

import com.github.miguelsombrero.osaan.competence_matching_service.application.model.MatchedSubscription;
import com.github.miguelsombrero.osaan.core.event.CompetenceRatedEvent;

import java.util.List;

public interface NotificationQueuePort {
    void queueNotification(String to, CompetenceRatedEvent event, List<MatchedSubscription> matches);
}
