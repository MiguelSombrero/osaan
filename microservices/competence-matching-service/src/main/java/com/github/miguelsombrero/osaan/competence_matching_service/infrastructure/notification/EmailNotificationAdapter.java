package com.github.miguelsombrero.osaan.competence_matching_service.infrastructure.notification;

import com.github.miguelsombrero.osaan.competence_matching_service.application.model.MatchedSubscription;
import com.github.miguelsombrero.osaan.competence_matching_service.application.port.NotificationPort;
import com.github.miguelsombrero.osaan.core.event.CompetenceRatedEvent;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;

import java.util.List;

@Slf4j
@Component
@RequiredArgsConstructor
public class EmailNotificationAdapter implements NotificationPort {

    private final JavaMailSender mailSender;

    @Override
    public void sendNotification(String to, CompetenceRatedEvent event, List<MatchedSubscription> matches) {
        log.debug("Sending the email about event {}", event.eventId());

        String employee = event.firstName() + " " + event.lastName();
        String subscriptions = matches.size() == 1 ? "your subscription" : matches.size() + " of your subscriptions";
        StringBuilder text = new StringBuilder(
                employee + " (" + event.email() + ") now meets " + subscriptions + ":\n");
        for (int i = 0; i < matches.size(); i++) {
            text.append('\n');
            if (matches.size() > 1) {
                text.append("Subscription ").append(i + 1).append('\n');
            }
            matches.get(i).conditions().forEach(c -> text.append(c.skillName()).append(", at least ")
                    .append(c.minRating()).append(": rated ").append(c.rating()).append('\n'));
        }
        for (CompetenceRatedEvent.Change change : event.changes()) {
            CompetenceRatedEvent.RatedSkill skill = event.skills().stream()
                    .filter(item -> item.skillId().equals(change.skillId())).findFirst().orElseThrow();
            if (matches.stream().flatMap(match -> match.conditions().stream())
                    .anyMatch(condition -> condition.skillName().equals(skill.skillName()))) {
                text.append("\nThe change: ").append(skill.skillName()).append(" is rated ").append(skill.rating()).append(", ")
                        .append(change.previousRating() == null
                                ? "a new skill in the profile."
                                : "up from " + change.previousRating() + ".");
            }
        }

        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom("competence-matching-service@osaan.dev.test");
        message.setTo(to);
        message.setSubject(employee + " now meets " + subscriptions);
        message.setText(text.toString());
        mailSender.send(message);
    }
}
