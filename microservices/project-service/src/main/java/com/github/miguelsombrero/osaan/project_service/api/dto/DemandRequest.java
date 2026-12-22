package com.github.miguelsombrero.osaan.project_service.api.dto;

import com.github.miguelsombrero.osaan.project_service.domain.DemandTerms;
import com.github.miguelsombrero.osaan.project_service.domain.RequiredCompetence;
import io.swagger.v3.oas.annotations.media.ArraySchema;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.util.List;

// The counts are not validated here: the domain refuses them with a problem type of their own
public record DemandRequest(
        @NotNull @ArraySchema(minItems = 1, maxItems = 5,
                schema = @Schema(implementation = DemandCompetenceRequest.class))
        List<@NotNull @Valid DemandCompetenceRequest> competences,
        @Schema(implementation = Integer.class, minimum = "1", maximum = "5", types = {"integer", "null"},
                description = "The most people who may share the demand, at most the number of competences; 1 when left out")
        BigDecimal people) {

    public DemandTerms terms() {
        return DemandTerms.of(competences.stream()
                .map(competence -> RequiredCompetence.of(competence.skillId(), competence.minimumRating()))
                .toList(), people);
    }
}
