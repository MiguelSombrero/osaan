package com.github.miguelsombrero.osaan.competence_matching_service.infrastructure.notification;

import com.github.miguelsombrero.osaan.competence_matching_service.application.model.MatchedSubscription;
import com.github.miguelsombrero.osaan.core.event.CompetenceRatedEvent;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.verify;

@ExtendWith(MockitoExtension.class)
class EmailNotificationAdapterTest {

    @Mock
    private JavaMailSender mailSender;

    @InjectMocks
    private EmailNotificationAdapter adapter;

    @Test
    void sendNotification_unrelatedChange_omitsItFromTheEmail() {
        CompetenceRatedEvent python = event(2);
        UUID other = UUID.randomUUID();
        CompetenceRatedEvent save = new CompetenceRatedEvent(python.eventId(), python.ratedAt(), python.employeeId(),
                python.firstName(), python.lastName(), python.email(),
                List.of(python.changes().getFirst(), new CompetenceRatedEvent.Change(other, null)),
                List.of(python.skills().getFirst(), new CompetenceRatedEvent.RatedSkill(other, "Docker", 4)));

        adapter.sendNotification("subscriber@example.com", save, List.of(match(condition("Python", 3, 3))));

        assertThat(sentMail().getText()).containsOnlyOnce("Python is rated 3").doesNotContain("Docker");
    }

    @Test
    void sendNotification_oneSubscriptionOfOneCondition_namesTheEmployeeTheConditionAndTheRating() {
        adapter.sendNotification("subscriber@example.com", event(null), List.of(match(condition("Python", 3, 3))));

        SimpleMailMessage sent = sentMail();
        assertThat(sent.getTo()).containsExactly("subscriber@example.com");
        // Mailpit answers 553 to a sender without a domain, where Mailhog took any text.
        assertThat(sent.getFrom()).matches("[^@\\s]+@[^@\\s]+");
        assertThat(sent.getSubject()).isEqualTo("John Doe now meets your subscription");
        assertThat(sent.getText()).isEqualTo("""
                John Doe (john@example.com) now meets your subscription:

                Python, at least 3: rated 3

                The change: Python is rated 3, a new skill in the profile.""");
    }

    @Test
    void sendNotification_raisedRating_namesThePreviousRating() {
        adapter.sendNotification("subscriber@example.com", event(2), List.of(match(condition("Python", 3, 3))));

        assertThat(sentMail().getText()).endsWith("The change: Python is rated 3, up from 2.");
    }

    @Test
    void sendNotification_severalConditions_listsEachWithThePersonsRatingInIt() {
        adapter.sendNotification("subscriber@example.com", event(2),
                List.of(match(condition("Python", 3, 3), condition("Docker", 4, 5))));

        assertThat(sentMail().getText()).contains("""

                Python, at least 3: rated 3
                Docker, at least 4: rated 5

                """);
    }

    @Test
    void sendNotification_severalSubscriptions_isOneMailListingEach() {
        adapter.sendNotification("subscriber@example.com", event(2), List.of(
                match(condition("Python", 3, 3)),
                match(condition("Python", 2, 3), condition("Docker", 4, 5))));

        SimpleMailMessage sent = sentMail();
        assertThat(sent.getSubject()).isEqualTo("John Doe now meets 2 of your subscriptions");
        assertThat(sent.getText()).contains("""
                now meets 2 of your subscriptions:

                Subscription 1
                Python, at least 3: rated 3

                Subscription 2
                Python, at least 2: rated 3
                Docker, at least 4: rated 5
                """);
    }

    private SimpleMailMessage sentMail() {
        ArgumentCaptor<SimpleMailMessage> captor = ArgumentCaptor.captor();
        verify(mailSender).send(captor.capture());
        return captor.getValue();
    }

    private static CompetenceRatedEvent event(Integer previousRating) {
        return CompetenceRatedEvent.read(UUID.randomUUID(), Instant.now(), UUID.randomUUID(), "John", "Doe",
                "john@example.com", null, null, UUID.randomUUID(), "Python", previousRating, 3);
    }

    private static MatchedSubscription match(MatchedSubscription.MetCondition... conditions) {
        return new MatchedSubscription(List.of(conditions));
    }

    private static MatchedSubscription.MetCondition condition(String skill, int minRating, int rating) {
        return new MatchedSubscription.MetCondition(skill, minRating, rating);
    }
}
