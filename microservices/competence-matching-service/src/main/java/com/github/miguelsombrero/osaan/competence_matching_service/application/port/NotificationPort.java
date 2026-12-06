package com.github.miguelsombrero.osaan.competence_matching_service.application.port;

import com.github.miguelsombrero.osaan.core.event.CompetenceRatedEvent;

public interface NotificationPort {
    void sendNotification(String to, CompetenceRatedEvent event);
}
