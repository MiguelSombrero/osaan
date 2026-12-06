package com.github.miguelsombrero.osaan.competence_matching_service.application.port;

import com.github.miguelsombrero.osaan.core.event.CompetenceRatedEvent;

public interface ProcessCompetenceRatedPort {
    void processEvent(CompetenceRatedEvent event);
}
