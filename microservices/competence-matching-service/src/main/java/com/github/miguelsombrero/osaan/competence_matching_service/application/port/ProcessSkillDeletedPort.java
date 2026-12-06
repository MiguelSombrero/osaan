package com.github.miguelsombrero.osaan.competence_matching_service.application.port;

import com.github.miguelsombrero.osaan.core.event.SkillDeletedEvent;

public interface ProcessSkillDeletedPort {
    void processEvent(SkillDeletedEvent event);
}
