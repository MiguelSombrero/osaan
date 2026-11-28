package com.github.miguelsombrero.osaan.competence_profile_service.infrastructure.persistence.mapper;

import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.Competence;
import com.github.miguelsombrero.osaan.competence_profile_service.infrastructure.persistence.entity.CompetenceEntity;
import org.mapstruct.Mapper;

@Mapper(componentModel = "spring")
public interface DomainEntityCompetenceMapper {

    Competence toDomain(CompetenceEntity entity);

    CompetenceEntity toEntity(Competence competence);
}
