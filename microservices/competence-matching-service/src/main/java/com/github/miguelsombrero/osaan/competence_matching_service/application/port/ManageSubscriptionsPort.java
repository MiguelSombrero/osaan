package com.github.miguelsombrero.osaan.competence_matching_service.application.port;

import com.github.miguelsombrero.osaan.competence_matching_service.application.model.SubscriptionDetail;

import java.util.List;
import java.util.UUID;

public interface ManageSubscriptionsPort {

    /**
     * The user's subscriptions. The email is the one the user's token carries now: notifications go to it.
     */
    List<SubscriptionDetail> getSubscriptions(String userId, String email);

    /**
     * @throws IllegalArgumentException when the catalog has no skill with that id
     */
    SubscriptionDetail createSubscription(String userId, String email, UUID skillId, int rating);

    void deleteSubscription(String userId, UUID id);
}
