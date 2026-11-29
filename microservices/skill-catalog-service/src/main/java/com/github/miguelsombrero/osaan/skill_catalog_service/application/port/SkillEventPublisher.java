package com.github.miguelsombrero.osaan.skill_catalog_service.application.port;

import com.github.miguelsombrero.osaan.core.event.SkillDeletedEvent;

public interface SkillEventPublisher {

    void publishSkillDeletedEvent(SkillDeletedEvent event);
}
