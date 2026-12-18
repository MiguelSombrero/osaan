package com.github.miguelsombrero.osaan.competence_matching_service.infrastructure.persistence.entity;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.relational.core.mapping.MappedCollection;
import org.springframework.data.relational.core.mapping.Table;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Table("subscriptions")
public class SubscriptionEntity {
    @Id
    private UUID id;
    private String userId;
    private String email;
    // The first condition, kept where the release before the conditions table reads it
    private UUID skillId;
    private int rating;
    private Instant createdAt;
    @MappedCollection(idColumn = "subscription_id", keyColumn = "ordinal")
    private List<SubscriptionConditionEntity> conditions;
}
