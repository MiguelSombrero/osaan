package com.github.miguelsombrero.osaan.competence_profile_service.application.port;

import com.github.miguelsombrero.osaan.core.event.SkillCreatedEvent;

public interface SkillEventPublisher {

    void publishSkillCreatedEvent(SkillCreatedEvent event);
}
