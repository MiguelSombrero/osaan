package com.github.miguelsombrero.osaan.competence_matching_service.infrastructure.notification;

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
    void sendNotification_newCompetence_namesTheEmployeeTheSkillAndTheRating() {
        CompetenceRatedEvent event = event(null);

        adapter.sendNotification("subscriber@example.com", event);

        SimpleMailMessage sent = sentMail();
        assertThat(sent.getTo()).containsExactly("subscriber@example.com");
        // Mailpit answers 553 to a sender without a domain, where Mailhog took any text.
        assertThat(sent.getFrom()).matches("[^@\\s]+@[^@\\s]+");
        assertThat(sent.getSubject()).isEqualTo("John Doe is rated 3 in Python");
        assertThat(sent.getText()).isEqualTo(
                "John Doe (john@example.com) is now rated 3 in Python, a new skill in the profile.");
    }

    @Test
    void sendNotification_raisedRating_namesThePreviousRating() {
        adapter.sendNotification("subscriber@example.com", event(2));

        assertThat(sentMail().getText()).isEqualTo(
                "John Doe (john@example.com) is now rated 3 in Python, up from 2.");
    }

    private SimpleMailMessage sentMail() {
        ArgumentCaptor<SimpleMailMessage> captor = ArgumentCaptor.captor();
        verify(mailSender).send(captor.capture());
        return captor.getValue();
    }

    private static CompetenceRatedEvent event(Integer previousRating) {
        return new CompetenceRatedEvent(UUID.randomUUID(), Instant.now(), UUID.randomUUID(), "John", "Doe",
                "john@example.com", UUID.randomUUID(), "Python", previousRating, 3);
    }
}
