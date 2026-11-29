package com.github.miguelsombrero.osaan.competence_matching_service.application.service;

import com.github.miguelsombrero.osaan.competence_matching_service.application.port.NotificationQueuePort;
import com.github.miguelsombrero.osaan.competence_matching_service.application.port.ProcessSkillEventPort;
import com.github.miguelsombrero.osaan.competence_matching_service.domain.entity.Subscription;
import com.github.miguelsombrero.osaan.competence_matching_service.domain.repository.SubscriptionRepository;
import com.github.miguelsombrero.osaan.core.event.SkillCreatedEvent;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class ProcessSkillEventService implements ProcessSkillEventPort {

    private final SubscriptionRepository repository;
    private final NotificationQueuePort notificationQueue;

    @Override
    public void processEvent(SkillCreatedEvent event) {
        // Queued rather than sent here, so that one failing send is retried on its own
        repository.findBySkillAndRatingLessThanEqual(event.skill(), event.rating()).stream()
                .map(Subscription::getEmail)
                .distinct()
                .forEach(email -> notificationQueue.queueNotification(email, event));
    }
}
