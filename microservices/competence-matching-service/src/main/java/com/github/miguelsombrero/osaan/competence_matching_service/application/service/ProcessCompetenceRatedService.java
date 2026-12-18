package com.github.miguelsombrero.osaan.competence_matching_service.application.service;

import com.github.miguelsombrero.osaan.competence_matching_service.application.model.MatchedSubscription;
import com.github.miguelsombrero.osaan.competence_matching_service.application.port.NotificationQueuePort;
import com.github.miguelsombrero.osaan.competence_matching_service.application.port.ProcessCompetenceRatedPort;
import com.github.miguelsombrero.osaan.competence_matching_service.domain.entity.Subscription;
import com.github.miguelsombrero.osaan.competence_matching_service.domain.repository.SubscriptionRepository;
import com.github.miguelsombrero.osaan.core.event.CompetenceRatedEvent;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class ProcessCompetenceRatedService implements ProcessCompetenceRatedPort {

    private final SubscriptionRepository repository;
    private final NotificationQueuePort notificationQueue;

    @Override
    public void processEvent(CompetenceRatedEvent event) {
        // A new competence had no rating, which no minimum is at or below
        int previousRating = event.previousRating() == null ? 0 : event.previousRating();
        Map<UUID, CompetenceRatedEvent.RatedSkill> skills = event.skills().stream()
                .collect(Collectors.toMap(CompetenceRatedEvent.RatedSkill::skillId, s -> s, (first, last) -> last));
        Map<UUID, Integer> ratings = new HashMap<>();
        skills.forEach((skillId, skill) -> ratings.put(skillId, skill.rating()));

        // The change newly meets a subscription when one of its conditions is reached by it (the repository
        // answers those) and, the list holding this change, the rest are met too. The list holds the changes
        // up to this event only, so of a request's events the one that completes a subscription mails it
        Map<String, List<MatchedSubscription>> byRecipient = new LinkedHashMap<>();
        repository.findWithConditionReachedBy(event.skillId(), previousRating, event.rating()).stream()
                .filter(subscription -> subscription.isMetBy(ratings))
                .filter(subscription -> !isOwner(subscription, event))
                .forEach(subscription -> byRecipient
                        .computeIfAbsent(subscription.getEmail(), email -> new ArrayList<>())
                        .add(matched(subscription, skills)));

        // Queued rather than sent here, so that one failing send is retried on its own
        byRecipient.forEach((email, matches) -> notificationQueue.queueNotification(email, event, matches));
    }

    private static MatchedSubscription matched(Subscription subscription, Map<UUID, CompetenceRatedEvent.RatedSkill> skills) {
        return new MatchedSubscription(subscription.getConditions().stream()
                .map(c -> new MatchedSubscription.MetCondition(
                        skills.get(c.skillId()).skillName(), c.minRating(), skills.get(c.skillId()).rating()))
                .toList());
    }

    // The employee's notification email is what the subscription was made with
    private static boolean isOwner(Subscription subscription, CompetenceRatedEvent event) {
        return subscription.getEmail().equalsIgnoreCase(event.email());
    }
}
