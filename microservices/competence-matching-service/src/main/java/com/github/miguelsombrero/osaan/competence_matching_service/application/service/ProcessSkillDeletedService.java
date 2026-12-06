package com.github.miguelsombrero.osaan.competence_matching_service.application.service;

import com.github.miguelsombrero.osaan.competence_matching_service.application.port.ProcessSkillDeletedPort;
import com.github.miguelsombrero.osaan.competence_matching_service.domain.repository.SubscriptionRepository;
import com.github.miguelsombrero.osaan.core.event.SkillDeletedEvent;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

@Slf4j
@Service
@RequiredArgsConstructor
public class ProcessSkillDeletedService implements ProcessSkillDeletedPort {

    private final SubscriptionRepository repository;

    // Deleting what is already gone is not an error, so a redelivered event is harmless
    @Override
    public void processEvent(SkillDeletedEvent event) {
        int removed = repository.deleteBySkillId(event.skillId());
        log.info("Removed {} subscriptions of the deleted skill {}", removed, event.skillId());
    }
}
