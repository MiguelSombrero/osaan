package com.github.miguelsombrero.osaan.competence_matching_service.application.service;

import com.github.miguelsombrero.osaan.competence_matching_service.application.port.NotificationQueuePort;
import com.github.miguelsombrero.osaan.competence_matching_service.application.port.ProcessCompetenceRatedPort;
import com.github.miguelsombrero.osaan.competence_matching_service.domain.entity.Subscription;
import com.github.miguelsombrero.osaan.competence_matching_service.domain.repository.SubscriptionRepository;
import com.github.miguelsombrero.osaan.core.event.CompetenceRatedEvent;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class ProcessCompetenceRatedService implements ProcessCompetenceRatedPort {

    private final SubscriptionRepository repository;
    private final NotificationQueuePort notificationQueue;

    @Override
    public void processEvent(CompetenceRatedEvent event) {
        // A new competence had no rating, which no minimum is at or below
        int previousRating = event.previousRating() == null ? 0 : event.previousRating();

        // Queued rather than sent here, so that one failing send is retried on its own
        repository.findBySkillIdAndRatingLessThanEqual(event.skillId(), event.rating()).stream()
                // The change newly meets the minimum: it was not met before, and is met now
                .filter(subscription -> subscription.getRating() > previousRating)
                .filter(subscription -> !isOwner(subscription, event))
                .map(Subscription::getEmail)
                .distinct()
                .forEach(email -> notificationQueue.queueNotification(email, event));
    }

    // The employee's notification email is what the subscription was made with
    private static boolean isOwner(Subscription subscription, CompetenceRatedEvent event) {
        return subscription.getEmail().equalsIgnoreCase(event.email());
    }
}
