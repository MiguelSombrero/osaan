package com.github.miguelsombrero.osaan.competence_matching_service.application.service;

import com.github.miguelsombrero.osaan.competence_matching_service.application.model.SubscriptionDetail;
import com.github.miguelsombrero.osaan.competence_matching_service.application.port.ManageSubscriptionsPort;
import com.github.miguelsombrero.osaan.competence_matching_service.application.port.SkillCatalogPort;
import com.github.miguelsombrero.osaan.competence_matching_service.domain.entity.Subscription;
import com.github.miguelsombrero.osaan.competence_matching_service.domain.repository.SubscriptionRepository;
import com.github.miguelsombrero.osaan.core.exception.ResourceNotFoundException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.time.Instant;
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

        // One lookup per skill, not per subscription. A skill the catalog no longer has is
        // deleted, and its subscriptions go when its SkillDeletedEvent is handled.
        Map<UUID, Optional<String>> names = new HashMap<>();
        return repository.findByUserId(userId).stream()
                .flatMap(subscription -> names
                        .computeIfAbsent(subscription.getSkillId(), skillCatalog::findSkillName)
                        .map(name -> new SubscriptionDetail(subscription, name))
                        .stream())
                .toList();
    }

    @Override
    public SubscriptionDetail createSubscription(String userId, String email, UUID skillId, int rating) {
        String skillName = skillCatalog.findSkillName(skillId)
                .orElseThrow(() -> new IllegalArgumentException("The catalog has no skill " + skillId));
        refreshEmail(userId, email);

        Subscription subscription = new Subscription(null, userId, email, skillId, rating, Instant.now());
        log.debug("Saving a subscription to skill {}", skillId);
        return new SubscriptionDetail(repository.save(subscription), skillName);
    }

    @Override
    public void deleteSubscription(String userId, UUID id) {
        int deleted = repository.deleteByIdAndUserId(id, userId);
        if (deleted == 0) {
            throw new ResourceNotFoundException("Subscription not found");
        }
    }

    // The token is the one source of the user's address: whatever the user's other subscriptions hold
    // from an earlier visit is replaced
    private void refreshEmail(String userId, String email) {
        if (StringUtils.hasText(email)) {
            repository.updateEmailByUserId(userId, email);
        }
    }
}
