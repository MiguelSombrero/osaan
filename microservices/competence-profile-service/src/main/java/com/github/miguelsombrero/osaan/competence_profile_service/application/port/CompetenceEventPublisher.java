package com.github.miguelsombrero.osaan.competence_profile_service.application.port;

import com.github.miguelsombrero.osaan.core.event.CompetenceRatedEvent;

public interface CompetenceEventPublisher {

    /**
     * Returns once the broker has confirmed the event, and throws when it cannot be published.
     */
    void publishCompetenceRated(CompetenceRatedEvent event);
}
