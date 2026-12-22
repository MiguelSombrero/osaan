package com.github.miguelsombrero.osaan.project_service.api.dto;

import com.github.miguelsombrero.osaan.project_service.application.DemandTeams;
import com.github.miguelsombrero.osaan.project_service.domain.Candidate;
import com.github.miguelsombrero.osaan.project_service.domain.RequiredCompetence;
import io.swagger.v3.oas.annotations.media.Schema;

import java.util.List;
import java.util.Map;
import java.util.UUID;

public record TeamsResponse(
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) List<TeamResponse> teams,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED,
                description = "Whether there are teams beyond these") boolean more,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED,
                description = "The competences nobody outside the project has at the minimum")
        List<DemandCompetenceResponse> unmetCompetences) {

    public static TeamsResponse from(DemandTeams found) {
        Map<UUID, String> names = found.demand().skillNames();
        List<RequiredCompetence> required = found.demand().demand().terms().competences();
        return new TeamsResponse(
                found.matches().teams().stream()
                        .map(team -> new TeamResponse(team.stream()
                                .map(person -> person(person, required, names))
                                .toList()))
                        .toList(),
                found.matches().more(),
                found.matches().unmet().stream()
                        .map(competence -> new DemandCompetenceResponse(competence.skillId(),
                                names.get(competence.skillId()), competence.minimumRating()))
                        .toList());
    }

    private static TeamPersonResponse person(Candidate person, List<RequiredCompetence> required, Map<UUID, String> names) {
        List<TeamRatingResponse> met = required.stream()
                .filter(competence -> person.ratings().getOrDefault(competence.skillId(), 0) >= competence.minimumRating())
                .map(competence -> new TeamRatingResponse(competence.skillId(), names.get(competence.skillId()),
                        person.ratings().get(competence.skillId())))
                .toList();
        return new TeamPersonResponse(person.id(), person.firstName(), person.lastName(), person.free(), met);
    }
}
