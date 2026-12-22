package com.github.miguelsombrero.osaan.project_service.api.dto;

import com.github.miguelsombrero.osaan.project_service.application.NamedDemand;
import io.swagger.v3.oas.annotations.media.Schema;

import java.util.List;
import java.util.UUID;

public record DemandResponse(
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) UUID id,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) List<DemandCompetenceResponse> competences,
        @Schema(minimum = "1", maximum = "5", requiredMode = Schema.RequiredMode.REQUIRED) int people) {

    public static DemandResponse from(NamedDemand named) {
        List<DemandCompetenceResponse> competences = named.demand().terms().competences().stream()
                .map(competence -> new DemandCompetenceResponse(competence.skillId(),
                        named.skillNames().get(competence.skillId()), competence.minimumRating()))
                .toList();
        return new DemandResponse(named.demand().id(), competences, named.demand().terms().people());
    }
}
