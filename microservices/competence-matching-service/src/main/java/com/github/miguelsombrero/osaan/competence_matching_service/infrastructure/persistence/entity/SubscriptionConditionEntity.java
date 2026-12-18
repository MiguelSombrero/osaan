package com.github.miguelsombrero.osaan.competence_matching_service.infrastructure.persistence.entity;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.relational.core.mapping.Table;

import java.util.UUID;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Table("subscription_conditions")
public class SubscriptionConditionEntity {
    private UUID skillId;
    private int minRating;
}
