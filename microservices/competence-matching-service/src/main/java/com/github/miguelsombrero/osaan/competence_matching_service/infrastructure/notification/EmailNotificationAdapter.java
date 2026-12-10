package com.github.miguelsombrero.osaan.competence_matching_service.infrastructure.notification;

import com.github.miguelsombrero.osaan.competence_matching_service.application.port.NotificationPort;
import com.github.miguelsombrero.osaan.core.event.CompetenceRatedEvent;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@RequiredArgsConstructor
public class EmailNotificationAdapter implements NotificationPort {

    private final JavaMailSender mailSender;

    @Override
    public void sendNotification(String to, CompetenceRatedEvent event) {
        log.debug("Sending the email about event {}", event.eventId());

        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom("competence-matching-service@osaan.dev.test");
        message.setTo(to);
        String employee = event.firstName() + " " + event.lastName();
        message.setSubject(employee + " is rated " + event.rating() + " in " + event.skillName());
        message.setText(employee + " (" + event.email() + ") is now rated " + event.rating()
                + " in " + event.skillName() + ", "
                + (event.previousRating() == null
                        ? "a new skill in the profile."
                        : "up from " + event.previousRating() + "."));
        mailSender.send(message);
    }
}
