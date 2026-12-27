package com.github.miguelsombrero.osaan.competence_profile_service.api.mapper;

import com.github.miguelsombrero.osaan.competence_profile_service.api.dto.CompetenceDto;
import com.github.miguelsombrero.osaan.competence_profile_service.api.dto.CompetenceRequest;
import com.github.miguelsombrero.osaan.competence_profile_service.api.dto.RatingHistoryDto;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.Competence;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.RatingHistory;
import com.github.miguelsombrero.osaan.competence_profile_service.api.dto.ProfileResponse;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.CompetenceProfile;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.ColleagueProfile;
import com.github.miguelsombrero.osaan.competence_profile_service.api.dto.ColleagueProfileResponse;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.RecentRating;
import com.github.miguelsombrero.osaan.competence_profile_service.api.dto.RecentRatingResponse;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.EmployeeSearchResult;
import com.github.miguelsombrero.osaan.competence_profile_service.api.dto.EmployeeSearchResultResponse;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.EmployeeCompetences;
import com.github.miguelsombrero.osaan.competence_profile_service.api.dto.EmployeeCompetencesResponse;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.CompetenceHolder;
import com.github.miguelsombrero.osaan.competence_profile_service.api.dto.CompetenceHolderResponse;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

@Mapper(componentModel = "spring")
public interface ApiDomainCompetenceMapper {

    ColleagueProfileResponse toResponse(ColleagueProfile model);

    RecentRatingResponse toResponse(RecentRating model);

    EmployeeSearchResultResponse toResponse(EmployeeSearchResult model);

    EmployeeCompetencesResponse toResponse(EmployeeCompetences model);

    CompetenceHolderResponse toResponse(CompetenceHolder model);

    ProfileResponse toResponse(CompetenceProfile profile);

    @Mapping(target = "id", ignore = true)
    @Mapping(target = "employeeId", ignore = true)
    Competence toDomain(CompetenceRequest dto);

    CompetenceDto toDto(Competence competence);

    RatingHistoryDto toDto(RatingHistory history);
}
