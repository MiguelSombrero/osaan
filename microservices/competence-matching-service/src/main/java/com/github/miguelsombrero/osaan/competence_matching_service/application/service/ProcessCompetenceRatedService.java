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
        Map<UUID, CompetenceRatedEvent.RatedSkill> skills = event.skills().stream()
                .collect(Collectors.toMap(CompetenceRatedEvent.RatedSkill::skillId, s -> s, (first, last) -> last));
        Map<UUID, Integer> ratings = new HashMap<>();
        skills.forEach((skillId, skill) -> ratings.put(skillId, skill.rating()));

        Map<UUID, Integer> before = new HashMap<>(ratings);
        for (CompetenceRatedEvent.Change change : event.changes()) {
            before.put(change.skillId(), change.previousRating() == null ? 0 : change.previousRating());
        }
        Map<String, List<MatchedSubscription>> byRecipient = new LinkedHashMap<>();
        event.changes().stream()
                .flatMap(change -> repository.findWithConditionReachedBy(change.skillId(),
                        before.get(change.skillId()), ratings.get(change.skillId())).stream())
                .distinct()
                .filter(subscription -> !subscription.isMetBy(before))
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
