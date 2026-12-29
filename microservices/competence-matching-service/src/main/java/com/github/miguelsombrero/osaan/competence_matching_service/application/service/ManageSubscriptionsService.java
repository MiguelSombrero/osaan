package com.github.miguelsombrero.osaan.competence_matching_service.application.service;

import com.github.miguelsombrero.osaan.core.exception.UnknownSkillException;
import com.github.miguelsombrero.osaan.competence_matching_service.application.model.SubscriptionDetail;
import com.github.miguelsombrero.osaan.competence_matching_service.application.port.ManageSubscriptionsPort;
import com.github.miguelsombrero.osaan.competence_matching_service.application.port.SkillCatalogPort;
import com.github.miguelsombrero.osaan.competence_matching_service.domain.entity.Subscription;
import com.github.miguelsombrero.osaan.competence_matching_service.domain.entity.SubscriptionCondition;
import com.github.miguelsombrero.osaan.competence_matching_service.domain.repository.SubscriptionRepository;
import com.github.miguelsombrero.osaan.core.exception.ResourceNotFoundException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class ManageSubscriptionsService implements ManageSubscriptionsPort {

    private final SubscriptionRepository repository;
    private final SkillCatalogPort skillCatalog;

    @Override
    public List<SubscriptionDetail> getSubscriptions(String userId, String email) {
        refreshEmail(userId, email);

        // One lookup per skill, not per condition. A skill the catalog no longer has is deleted, and
        // the subscriptions with a condition on it go when its SkillDeletedEvent is handled.
        Map<UUID, Optional<String>> names = new HashMap<>();
        return repository.findByUserId(userId).stream()
                .flatMap(subscription -> detail(subscription, names).stream())
                .toList();
    }

    @Override
    public SubscriptionDetail createSubscription(String userId, String email, List<SubscriptionCondition> conditions) {
        Subscription subscription = new Subscription(null, userId, email, conditions, Instant.now());
        Map<UUID, Optional<String>> names = new HashMap<>();
        List<UUID> missing = subscription.getConditions().stream().map(SubscriptionCondition::skillId)
                .filter(id -> names.computeIfAbsent(id, skillCatalog::findSkillName).isEmpty()).toList();
        if (!missing.isEmpty()) {
            throw new UnknownSkillException(missing);
        }
        refreshEmail(userId, email);

        log.debug("Saving a subscription with {} conditions", subscription.getConditions().size());
        return detail(repository.save(subscription), names).orElseThrow();
    }

    @Override
    public void deleteSubscription(String userId, UUID id) {
        int deleted = repository.deleteByIdAndUserId(id, userId);
        if (deleted == 0) {
            throw new ResourceNotFoundException("Subscription not found");
        }
    }

    /** Empty when the catalog no longer has a condition's skill. */
    private Optional<SubscriptionDetail> detail(Subscription subscription, Map<UUID, Optional<String>> names) {
        List<SubscriptionDetail.Condition> conditions = new ArrayList<>();
        for (SubscriptionCondition condition : subscription.getConditions()) {
            Optional<String> name = names.computeIfAbsent(condition.skillId(), skillCatalog::findSkillName);
            if (name.isEmpty()) {
                return Optional.empty();
            }
            conditions.add(new SubscriptionDetail.Condition(condition.skillId(), name.get(), condition.minRating()));
        }
        return Optional.of(new SubscriptionDetail(subscription, conditions));
    }

    // The token is the one source of the user's address: whatever the user's other subscriptions hold
    // from an earlier visit is replaced
    private void refreshEmail(String userId, String email) {
        if (StringUtils.hasText(email)) {
            repository.updateEmailByUserId(userId, email);
        }
    }
}
