package com.github.miguelsombrero.osaan.competence_matching_service.application.service;

import com.github.miguelsombrero.osaan.competence_matching_service.application.model.MatchedSubscription;
import com.github.miguelsombrero.osaan.competence_matching_service.application.model.MatchedSubscription.MetCondition;
import com.github.miguelsombrero.osaan.competence_matching_service.application.port.NotificationQueuePort;
import com.github.miguelsombrero.osaan.competence_matching_service.domain.entity.Subscription;
import com.github.miguelsombrero.osaan.competence_matching_service.domain.entity.SubscriptionCondition;
import com.github.miguelsombrero.osaan.competence_matching_service.domain.repository.SubscriptionRepository;
import com.github.miguelsombrero.osaan.core.event.CompetenceRatedEvent;
import com.github.miguelsombrero.osaan.core.event.CompetenceRatedEvent.RatedSkill;
import com.github.miguelsombrero.osaan.core.event.CompetenceRatedEventExample;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ProcessCompetenceRatedServiceTest {

    private static final UUID JAVA_ID = UUID.fromString("e8b2d4f6-1a3c-4d5e-9f70-2c4a6b8d0e12");
    private static final UUID DOCKER_ID = UUID.fromString("7c3f9a10-5b2e-4d86-b1a4-0e9d6c8f2a53");
    private static final String OWNER_EMAIL = "anna.korhonen@example.com";

    @Mock
    private SubscriptionRepository repository;

    @Mock
    private NotificationQueuePort notificationQueue;

    @InjectMocks
    private ProcessCompetenceRatedService service;

    @Test
    void processEvent_previousReleaseMessage_usesItsSingleChangeAndOtherSkills() {
        ObjectNode payload = (ObjectNode)
                CompetenceRatedEventExample.load().payload().deepCopy();
        payload.remove("changes");
        payload.put("skillId", JAVA_ID.toString());
        payload.put("skillName", "Java");
        payload.put("previousRating", 2);
        payload.put("rating", 4);
        CompetenceRatedEvent event = JsonMapper.builder().build()
                .treeToValue(payload, CompetenceRatedEvent.class);
        when(repository.findWithConditionReachedBy(JAVA_ID, 2, 4)).thenReturn(List.of(
                subscription("new@example.com", new SubscriptionCondition(JAVA_ID, 4),
                        new SubscriptionCondition(DOCKER_ID, 3))));

        service.processEvent(event);

        verify(notificationQueue).queueNotification("new@example.com", event, List.of(
                new MatchedSubscription(List.of(new MetCondition("Java", 4, 4), new MetCondition("Docker", 3, 3)))));
    }

    @Test
    void processEvent_twoNewMatchesForOneManager_queuesOneEmail() {
        CompetenceRatedEvent event = new CompetenceRatedEvent(UUID.randomUUID(), Instant.now(), UUID.randomUUID(),
                "Anna", "Korhonen", OWNER_EMAIL,
                List.of(new CompetenceRatedEvent.Change(JAVA_ID, 2), new CompetenceRatedEvent.Change(DOCKER_ID, null)),
                List.of(java(5), new RatedSkill(DOCKER_ID, "Docker", 3)));
        when(repository.findWithConditionReachedBy(JAVA_ID, 2, 5)).thenReturn(List.of(
                subscription("new@example.com", new SubscriptionCondition(JAVA_ID, 4))));
        when(repository.findWithConditionReachedBy(DOCKER_ID, 0, 3)).thenReturn(List.of(
                subscription("new@example.com", new SubscriptionCondition(DOCKER_ID, 2))));

        service.processEvent(event);

        verify(notificationQueue).queueNotification("new@example.com", event, List.of(
                new MatchedSubscription(List.of(new MetCondition("Java", 4, 5))),
                new MatchedSubscription(List.of(new MetCondition("Docker", 2, 3)))));
        verifyNoMoreInteractions(notificationQueue);
    }

    @Test
    void processEvent_asksForTheSubscriptionsTheChangeReaches() {
        CompetenceRatedEvent event = event(JAVA_ID, 2, 5, List.of(java(5)));

        service.processEvent(event);

        verify(repository).findWithConditionReachedBy(JAVA_ID, 2, 5);
        verifyNoInteractions(notificationQueue);
    }

    @Test
    void processEvent_newCompetence_asksFromRatingZero() {
        service.processEvent(event(JAVA_ID, null, 3, List.of(java(3))));

        verify(repository).findWithConditionReachedBy(JAVA_ID, 0, 3);
    }

    @Test
    void processEvent_oneConditionReached_mailsTheSubscriberWithTheRatingInIt() {
        Subscription subscription = subscription("new@example.com", new SubscriptionCondition(JAVA_ID, 4));
        CompetenceRatedEvent event = event(JAVA_ID, 2, 5, List.of(java(5)));
        when(repository.findWithConditionReachedBy(JAVA_ID, 2, 5)).thenReturn(List.of(subscription));

        service.processEvent(event);

        verify(notificationQueue).queueNotification("new@example.com", event,
                List.of(new MatchedSubscription(List.of(new MetCondition("Java", 4, 5)))));
        verifyNoMoreInteractions(notificationQueue);
    }

    @Test
    void processEvent_theChangeCompletesTwoConditions_mailsOnceWithBoth() {
        Subscription subscription = subscription("new@example.com",
                new SubscriptionCondition(JAVA_ID, 4), new SubscriptionCondition(DOCKER_ID, 3));
        CompetenceRatedEvent event = event(JAVA_ID, 2, 4, List.of(docker(5), java(4)));
        when(repository.findWithConditionReachedBy(JAVA_ID, 2, 4)).thenReturn(List.of(subscription));

        service.processEvent(event);

        verify(notificationQueue).queueNotification("new@example.com", event,
                List.of(new MatchedSubscription(List.of(new MetCondition("Java", 4, 4), new MetCondition("Docker", 3, 5)))));
        verifyNoMoreInteractions(notificationQueue);
    }

    @Test
    void processEvent_theChangeLeavesAConditionUnmet_mailsNobody() {
        Subscription subscription = subscription("new@example.com",
                new SubscriptionCondition(JAVA_ID, 4), new SubscriptionCondition(DOCKER_ID, 3));
        when(repository.findWithConditionReachedBy(JAVA_ID, 2, 4)).thenReturn(List.of(subscription));

        service.processEvent(event(JAVA_ID, 2, 4, List.of(docker(2), java(4))));

        verifyNoInteractions(notificationQueue);
    }

    @Test
    void processEvent_theOtherConditionsSkillIsMissingFromTheProfile_mailsNobody() {
        Subscription subscription = subscription("new@example.com",
                new SubscriptionCondition(JAVA_ID, 4), new SubscriptionCondition(DOCKER_ID, 1));
        when(repository.findWithConditionReachedBy(JAVA_ID, 2, 4)).thenReturn(List.of(subscription));

        service.processEvent(event(JAVA_ID, 2, 4, List.of(java(4))));

        verifyNoInteractions(notificationQueue);
    }

    // The profile service gives each event the changes up to it and not after it, so only the event
    // that completes the conditions mails, in whichever order the events are handled
    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void processEvent_oneRequestRatesBothSkills_mailsOnce(boolean javaFirst) {
        Subscription subscription = subscription("new@example.com",
                new SubscriptionCondition(JAVA_ID, 4), new SubscriptionCondition(DOCKER_ID, 4));
        CompetenceRatedEvent javaEvent = event(JAVA_ID, 2, 4, List.of(docker(2), java(4)));
        CompetenceRatedEvent dockerEvent = event(DOCKER_ID, 2, 4, List.of(docker(4), java(4)));
        when(repository.findWithConditionReachedBy(JAVA_ID, 2, 4)).thenReturn(List.of(subscription));
        when(repository.findWithConditionReachedBy(DOCKER_ID, 2, 4)).thenReturn(List.of(subscription));

        if (javaFirst) {
            service.processEvent(javaEvent);
            service.processEvent(dockerEvent);
        } else {
            service.processEvent(dockerEvent);
            service.processEvent(javaEvent);
        }

        verify(notificationQueue).queueNotification(any(), any(), anyList());
        verify(notificationQueue).queueNotification("new@example.com", dockerEvent,
                List.of(new MatchedSubscription(List.of(new MetCondition("Java", 4, 4), new MetCondition("Docker", 4, 4)))));
    }

    @Test
    void processEvent_ownerSubscribedToTheirOwnSkills_isSkipped() {
        Subscription owner = subscription("Anna.Korhonen@example.com", new SubscriptionCondition(JAVA_ID, 1));
        Subscription other = subscription("other@example.com", new SubscriptionCondition(JAVA_ID, 1));
        CompetenceRatedEvent event = event(JAVA_ID, null, 3, List.of(java(3)));
        when(repository.findWithConditionReachedBy(JAVA_ID, 0, 3)).thenReturn(List.of(owner, other));

        service.processEvent(event);

        verify(notificationQueue).queueNotification("other@example.com", event,
                List.of(new MatchedSubscription(List.of(new MetCondition("Java", 1, 3)))));
        verifyNoMoreInteractions(notificationQueue);
    }

    @Test
    void processEvent_twoSubscriptionsOfOneAddress_queuesOneNotificationListingBoth() {
        Subscription basic = subscription("a@example.com", new SubscriptionCondition(JAVA_ID, 1));
        Subscription solid = subscription("a@example.com", new SubscriptionCondition(JAVA_ID, 3));
        CompetenceRatedEvent event = event(JAVA_ID, null, 3, List.of(java(3)));
        when(repository.findWithConditionReachedBy(JAVA_ID, 0, 3)).thenReturn(List.of(basic, solid));

        service.processEvent(event);

        verify(notificationQueue).queueNotification("a@example.com", event, List.of(
                new MatchedSubscription(List.of(new MetCondition("Java", 1, 3))),
                new MatchedSubscription(List.of(new MetCondition("Java", 3, 3)))));
        verifyNoMoreInteractions(notificationQueue);
    }

    private static Subscription subscription(String email, SubscriptionCondition... conditions) {
        return new Subscription(UUID.randomUUID(), "user-" + email, email, List.of(conditions), Instant.now());
    }

    private static RatedSkill java(int rating) {
        return new RatedSkill(JAVA_ID, "Java", rating);
    }

    private static RatedSkill docker(int rating) {
        return new RatedSkill(DOCKER_ID, "Docker", rating);
    }

    private static CompetenceRatedEvent event(UUID skillId, Integer previousRating, int rating, List<RatedSkill> skills) {
        String skillName = skillId.equals(JAVA_ID) ? "Java" : "Docker";
        return CompetenceRatedEvent.read(UUID.randomUUID(), Instant.now(), UUID.randomUUID(), "Anna", "Korhonen",
                OWNER_EMAIL, null, skills, skillId, skillName, previousRating, rating);
    }
}
