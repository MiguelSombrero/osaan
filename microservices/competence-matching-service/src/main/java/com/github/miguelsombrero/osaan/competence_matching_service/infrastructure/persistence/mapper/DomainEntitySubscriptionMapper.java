package com.github.miguelsombrero.osaan.competence_matching_service.infrastructure.persistence.mapper;

import com.github.miguelsombrero.osaan.competence_matching_service.domain.entity.Subscription;
import com.github.miguelsombrero.osaan.competence_matching_service.domain.entity.SubscriptionCondition;
import com.github.miguelsombrero.osaan.competence_matching_service.infrastructure.persistence.entity.SubscriptionConditionEntity;
import com.github.miguelsombrero.osaan.competence_matching_service.infrastructure.persistence.entity.SubscriptionEntity;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

@Mapper(componentModel = "spring")
public interface DomainEntitySubscriptionMapper {

    Subscription entityToDomain(SubscriptionEntity entity);

    @Mapping(target = "skillId", expression = "java(domain.getConditions().get(0).skillId())")
    @Mapping(target = "rating", expression = "java(domain.getConditions().get(0).minRating())")
    SubscriptionEntity domainToEntity(Subscription domain);

    SubscriptionCondition entityToDomain(SubscriptionConditionEntity entity);

    SubscriptionConditionEntity domainToEntity(SubscriptionCondition domain);
}
