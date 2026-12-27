package com.github.miguelsombrero.osaan.competence_profile_service.api.mapper;

import com.github.miguelsombrero.osaan.competence_profile_service.api.dto.CompetenceDto;
import com.github.miguelsombrero.osaan.competence_profile_service.api.dto.CompetenceRequest;
import com.github.miguelsombrero.osaan.competence_profile_service.api.dto.RatingHistoryDto;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.Competence;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.RatingHistory;
import com.github.miguelsombrero.osaan.competence_profile_service.api.dto.ProfileResponse;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.CompetenceProfile;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

@Mapper(componentModel = "spring")
public interface ApiDomainCompetenceMapper {

    ProfileResponse toResponse(CompetenceProfile profile);

    @Mapping(target = "id", ignore = true)
    @Mapping(target = "employeeId", ignore = true)
    Competence toDomain(CompetenceRequest dto);

    CompetenceDto toDto(Competence competence);

    RatingHistoryDto toDto(RatingHistory history);
}
