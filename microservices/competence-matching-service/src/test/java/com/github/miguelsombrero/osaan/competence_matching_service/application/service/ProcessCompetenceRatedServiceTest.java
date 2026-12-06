package com.github.miguelsombrero.osaan.competence_matching_service.application.service;

import com.github.miguelsombrero.osaan.competence_matching_service.application.port.NotificationQueuePort;
import com.github.miguelsombrero.osaan.competence_matching_service.domain.entity.Subscription;
import com.github.miguelsombrero.osaan.competence_matching_service.domain.repository.SubscriptionRepository;
import com.github.miguelsombrero.osaan.core.event.CompetenceRatedEvent;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ProcessCompetenceRatedServiceTest {

    private static final UUID JAVA_ID = UUID.fromString("e8b2d4f6-1a3c-4d5e-9f70-2c4a6b8d0e12");

    @Mock
    private SubscriptionRepository repository;

    @Mock
    private NotificationQueuePort notificationQueue;

    @InjectMocks
    private ProcessCompetenceRatedService service;

    @Test
    void processEvent_ratingRises_notifiesOnlyTheSubscribersWhoseMinimumItNewlyMeets() {
        // The repository answers every minimum up to the new rating
        Subscription alreadyMet = subscription("met@example.com", 1);
        Subscription newlyMet = subscription("new@example.com", 4);
        CompetenceRatedEvent event = event(2, 5, "anna.korhonen@example.com");
        when(repository.findBySkillIdAndRatingLessThanEqual(JAVA_ID, 5)).thenReturn(List.of(alreadyMet, newlyMet));

        service.processEvent(event);

        verify(notificationQueue).queueNotification("new@example.com", event);
        verifyNoMoreInteractions(notificationQueue);
    }

    @Test
    void processEvent_newCompetence_notifiesEverySubscriberItMeets() {
        Subscription low = subscription("low@example.com", 1);
        Subscription exact = subscription("exact@example.com", 3);
        CompetenceRatedEvent event = event(null, 3, "anna.korhonen@example.com");
        when(repository.findBySkillIdAndRatingLessThanEqual(JAVA_ID, 3)).thenReturn(List.of(low, exact));

        service.processEvent(event);

        verify(notificationQueue).queueNotification("low@example.com", event);
        verify(notificationQueue).queueNotification("exact@example.com", event);
    }

    @Test
    void processEvent_ratingDrops_notifiesNobody() {
        CompetenceRatedEvent event = event(5, 3, "anna.korhonen@example.com");
        when(repository.findBySkillIdAndRatingLessThanEqual(JAVA_ID, 3))
                .thenReturn(List.of(subscription("a@example.com", 1), subscription("b@example.com", 3)));

        service.processEvent(event);

        verifyNoMoreInteractions(notificationQueue);
    }

    @Test
    void processEvent_ownerSubscribedToTheSkill_isSkipped() {
        Subscription owner = subscription("Anna.Korhonen@example.com", 1);
        Subscription other = subscription("other@example.com", 1);
        CompetenceRatedEvent event = event(null, 3, "anna.korhonen@example.com");
        when(repository.findBySkillIdAndRatingLessThanEqual(JAVA_ID, 3)).thenReturn(List.of(owner, other));

        service.processEvent(event);

        verify(notificationQueue).queueNotification("other@example.com", event);
        verifyNoMoreInteractions(notificationQueue);
    }

    @Test
    void processEvent_twoSubscriptionsOfOneAddress_queuesOneNotification() {
        Subscription basic = subscription("a@example.com", 1);
        Subscription solid = subscription("a@example.com", 3);
        CompetenceRatedEvent event = event(null, 3, "anna.korhonen@example.com");
        when(repository.findBySkillIdAndRatingLessThanEqual(JAVA_ID, 3)).thenReturn(List.of(basic, solid));

        service.processEvent(event);

        verify(notificationQueue).queueNotification("a@example.com", event);
        verifyNoMoreInteractions(notificationQueue);
    }

    private static Subscription subscription(String email, int minimum) {
        return new Subscription(UUID.randomUUID(), "user-" + email, email, JAVA_ID, minimum, Instant.now());
    }

    private static CompetenceRatedEvent event(Integer previousRating, int rating, String ownerEmail) {
        return new CompetenceRatedEvent(UUID.randomUUID(), Instant.now(), UUID.randomUUID(), "Anna", "Korhonen",
                ownerEmail, JAVA_ID, "Java", previousRating, rating);
    }
}
