package com.github.miguelsombrero.osaan.competence_matching_service.application.port;

import com.github.miguelsombrero.osaan.competence_matching_service.application.model.SubscriptionDetail;
import com.github.miguelsombrero.osaan.competence_matching_service.domain.entity.SubscriptionCondition;

import java.util.List;
import java.util.UUID;

public interface ManageSubscriptionsPort {

    /**
     * The user's subscriptions. The email is the one the user's token carries now: notifications go to it.
     */
    List<SubscriptionDetail> getSubscriptions(String userId, String email);

    /**
     * @throws IllegalArgumentException when there are not one to five conditions, a skill is listed twice,
     *                                  a minimum is not from 1 to 5 or the catalog has no skill with an id
     */
    SubscriptionDetail createSubscription(String userId, String email, List<SubscriptionCondition> conditions);

    void deleteSubscription(String userId, UUID id);
}
