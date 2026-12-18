package com.github.miguelsombrero.osaan.competence_matching_service.domain.repository;

import com.github.miguelsombrero.osaan.competence_matching_service.domain.entity.Subscription;

import java.util.List;
import java.util.UUID;

public interface SubscriptionRepository {
    List<Subscription> findByUserId(String userId);
    Subscription save(Subscription subscription);
    int deleteByIdAndUserId(UUID id, String userId);

    /**
     * The subscriptions with a condition on the skill whose minimum is above the previous rating and
     * at most the new one: the ones a change from the one to the other can have newly met.
     */
    List<Subscription> findWithConditionReachedBy(UUID skillId, int previousRating, int rating);

    /** Removes every subscription with a condition on the skill, whole, and returns how many. */
    int deleteBySkillId(UUID skillId);
    void updateEmailByUserId(String userId, String email);
}
