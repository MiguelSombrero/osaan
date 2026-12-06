package com.github.miguelsombrero.osaan.competence_matching_service.api.mapper;

import com.github.miguelsombrero.osaan.competence_matching_service.api.dto.SubscriptionDto;
import com.github.miguelsombrero.osaan.competence_matching_service.application.model.SubscriptionDetail;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

@Mapper(componentModel = "spring")
public interface ApiDomainSubscriptionMapper {

    @Mapping(target = ".", source = "subscription")
    SubscriptionDto domainToApi(SubscriptionDetail detail);
}
