package com.github.miguelsombrero.osaan.competence_matching_service.api.mapper;

import com.github.miguelsombrero.osaan.competence_matching_service.api.dto.ConditionDto;
import com.github.miguelsombrero.osaan.competence_matching_service.api.dto.SubscriptionDto;
import com.github.miguelsombrero.osaan.competence_matching_service.application.model.SubscriptionDetail;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

@Mapper(componentModel = "spring")
public interface ApiDomainSubscriptionMapper {

    @Mapping(target = ".", source = "subscription")
    @Mapping(target = "conditions", source = "conditions")
    SubscriptionDto domainToApi(SubscriptionDetail detail);

    ConditionDto domainToApi(SubscriptionDetail.Condition condition);
}
