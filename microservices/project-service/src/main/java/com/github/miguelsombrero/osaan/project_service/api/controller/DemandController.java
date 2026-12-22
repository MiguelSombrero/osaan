package com.github.miguelsombrero.osaan.project_service.api.controller;

import com.github.miguelsombrero.osaan.core.security.AuthenticatedUser;
import com.github.miguelsombrero.osaan.project_service.api.dto.DemandRequest;
import com.github.miguelsombrero.osaan.project_service.api.dto.DemandResponse;
import com.github.miguelsombrero.osaan.project_service.api.dto.TeamsResponse;
import com.github.miguelsombrero.osaan.project_service.application.DemandService;
import com.github.miguelsombrero.osaan.project_service.application.TeamService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/v1/projects/{projectId}/demands")
@SecurityRequirement(name = "bearer")
@Tag(name = "Project demand")
@RequiredArgsConstructor
class DemandController {

    private final DemandService demands;
    private final TeamService teams;

    @Operation(summary = "Add a demand to a project owned by the caller")
    @ApiResponse(responseCode = "201", description = "Created")
    @ApiResponse(responseCode = "400", description = "Invalid request, or refused with the problem type in `type`: "
            + ProjectProblems.COMPETENCE_COUNT + ", " + ProjectProblems.SKILL_REPEATED + ", "
            + ProjectProblems.INVALID_RATING + ", " + ProjectProblems.INVALID_PEOPLE + " or " + ProjectProblems.TOO_MANY_PEOPLE)
    @ApiResponse(responseCode = "404", description = "Project not found, or no such skill (" + ProjectProblems.UNKNOWN_SKILL + ")")
    @ApiResponse(responseCode = "409", description = ProjectProblems.DEMAND_LIMIT + " or " + ProjectProblems.DEMAND_DUPLICATE)
    @ApiResponse(responseCode = "503", description = "skill-catalog-service does not answer, so the skills cannot be checked: retry")
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public DemandResponse addDemand(
            @Parameter(hidden = true) AuthenticatedUser caller, @PathVariable UUID projectId,
            @Valid @RequestBody DemandRequest request) {
        return DemandResponse.from(demands.add(projectId, Callers.ownerSubject(caller), request.terms()));
    }

    @Operation(summary = "List the demands of a project owned by the caller, oldest first",
            description = "A demand with a skill that has been deleted from the catalog is removed by this read.")
    @ApiResponse(responseCode = "200", description = "OK")
    @ApiResponse(responseCode = "400", description = "Invalid project ID")
    @ApiResponse(responseCode = "404", description = "Project not found")
    @ApiResponse(responseCode = "503", description = "skill-catalog-service does not answer, so nothing is read or removed: retry")
    @GetMapping
    public List<DemandResponse> listDemands(
            @Parameter(hidden = true) AuthenticatedUser caller, @PathVariable UUID projectId) {
        return demands.list(projectId, Callers.ownerSubject(caller)).stream().map(DemandResponse::from).toList();
    }

    @Operation(summary = "Find the teams that meet a demand of a project owned by the caller",
            description = "A team is a set of at most the demanded number of people, none of them in the project,"
                    + " who cover the demand and of whom nobody can be left out. Teams where everyone has at least 10%"
                    + " free come first, then the smallest, then the highest sum of each competence's best rating, then"
                    + " names. The first 50 are answered. A demand with a skill deleted from the catalog is removed by"
                    + " this read.")
    @ApiResponse(responseCode = "200", description = "OK")
    @ApiResponse(responseCode = "400", description = "Invalid IDs")
    @ApiResponse(responseCode = "404", description = "Project or demand in the project not found")
    @ApiResponse(responseCode = "503", description = "A service that is asked for skills, ratings or names does not answer: retry")
    @GetMapping("/{demandId}/teams")
    public TeamsResponse teams(
            @Parameter(hidden = true) AuthenticatedUser caller, @PathVariable UUID projectId,
            @PathVariable UUID demandId) {
        return TeamsResponse.from(teams.find(projectId, Callers.ownerSubject(caller), demandId));
    }

    @Operation(summary = "Remove a demand from a project owned by the caller")
    @ApiResponse(responseCode = "204", description = "No Content")
    @ApiResponse(responseCode = "400", description = "Invalid IDs")
    @ApiResponse(responseCode = "404", description = "Project or demand in the project not found")
    @DeleteMapping("/{demandId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removeDemand(
            @Parameter(hidden = true) AuthenticatedUser caller, @PathVariable UUID projectId,
            @PathVariable UUID demandId) {
        demands.remove(projectId, Callers.ownerSubject(caller), demandId);
    }
}
