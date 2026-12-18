package com.github.miguelsombrero.osaan.competence_matching_service.application.port;

import com.github.miguelsombrero.osaan.competence_matching_service.application.model.MatchedSubscription;
import com.github.miguelsombrero.osaan.core.event.CompetenceRatedEvent;

import java.util.List;

public interface NotificationPort {
    /** The mail to one recipient about one rating change, for the subscriptions it newly met. */
    void sendNotification(String to, CompetenceRatedEvent event, List<MatchedSubscription> matches);
}
