package com.github.miguelsombrero.osaan.competence_profile_service.api.mapper;

import com.github.miguelsombrero.osaan.competence_profile_service.api.dto.CompetenceDto;
import com.github.miguelsombrero.osaan.competence_profile_service.api.dto.RatingHistoryDto;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.Competence;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.RatingHistory;
import org.mapstruct.Mapper;

@Mapper(componentModel = "spring")
public interface ApiDomainCompetenceMapper {

    Competence toDomain(CompetenceDto dto);

    CompetenceDto toDto(Competence competence);

    RatingHistoryDto toDto(RatingHistory history);
}
