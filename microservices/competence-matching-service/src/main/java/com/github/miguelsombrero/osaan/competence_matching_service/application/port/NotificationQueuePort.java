package com.github.miguelsombrero.osaan.competence_matching_service.application.port;

import com.github.miguelsombrero.osaan.core.event.CompetenceRatedEvent;

public interface NotificationQueuePort {
    void queueNotification(String to, CompetenceRatedEvent event);
}
