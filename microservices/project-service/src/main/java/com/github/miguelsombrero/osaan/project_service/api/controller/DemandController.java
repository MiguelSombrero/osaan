package com.github.miguelsombrero.osaan.project_service.api.controller;

import com.github.miguelsombrero.osaan.core.exception.UnknownSkillException;
import com.github.miguelsombrero.osaan.core.security.AuthenticatedUser;
import com.github.miguelsombrero.osaan.project_service.api.dto.DemandRequest;
import com.github.miguelsombrero.osaan.project_service.api.dto.DemandResponse;
import com.github.miguelsombrero.osaan.project_service.api.dto.NarrowingRequest;
import com.github.miguelsombrero.osaan.project_service.api.dto.TeamsResponse;
import com.github.miguelsombrero.osaan.project_service.application.DemandService;
import com.github.miguelsombrero.osaan.project_service.application.TeamService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/v1/projects/{projectId}/demand")
@SecurityRequirement(name = "bearer")
@Tag(name = "Project demand")
@RequiredArgsConstructor
class DemandController {

    private final DemandService demands;
    private final TeamService teams;

    @Operation(summary = "Save the demand of a project owned by the caller",
            description = "A project has one demand. Saving replaces it.")
    @ApiResponse(responseCode = "200", description = "OK")
    @ApiResponse(responseCode = "400", description = "Invalid request, or refused with the problem type in `type`: "
            + ProjectProblems.COMPETENCE_COUNT + ", " + ProjectProblems.SKILL_REPEATED + ", "
            + ProjectProblems.INVALID_RATING + ", " + ProjectProblems.INVALID_PEOPLE + " or " + ProjectProblems.TOO_MANY_PEOPLE)
    @ApiResponse(responseCode = "404", description = "Project not found, or no such skill (" + UnknownSkillException.TYPE + ")")
    @ApiResponse(responseCode = "503", description = "skill-catalog-service does not answer, so the skills cannot be checked: retry")
    @PutMapping
    public DemandResponse saveDemand(
            @Parameter(hidden = true) AuthenticatedUser caller, @PathVariable UUID projectId,
            @Valid @RequestBody DemandRequest request) {
        return DemandResponse.from(demands.save(projectId, Callers.ownerSubject(caller), request.terms()));
    }

    @Operation(summary = "Get the demand of a project owned by the caller",
            description = "A demand with a skill that has been deleted from the catalog is removed by this read.")
    @ApiResponse(responseCode = "200", description = "OK")
    @ApiResponse(responseCode = "204", description = "The project has no demand", content = @Content)
    @ApiResponse(responseCode = "400", description = "Invalid project ID")
    @ApiResponse(responseCode = "404", description = "Project not found")
    @ApiResponse(responseCode = "503", description = "skill-catalog-service does not answer, so nothing is read or removed: retry")
    @GetMapping
    public ResponseEntity<DemandResponse> getDemand(
            @Parameter(hidden = true) AuthenticatedUser caller, @PathVariable UUID projectId) {
        return demands.find(projectId, Callers.ownerSubject(caller))
                .map(demand -> ResponseEntity.ok(DemandResponse.from(demand)))
                .orElseGet(() -> ResponseEntity.noContent().build());
    }

    @Operation(summary = "Find the teams that meet the demand of a project owned by the caller",
            description = "A team is a set of at most the demanded number of people, none of them in the project,"
                    + " who cover the demand and of whom nobody can be left out. Teams where everyone has at least 10%"
                    + " free come first, then the smallest, then the highest sum of each competence's best rating, then"
                    + " names. The first 50 are answered. A demand with a skill deleted from the catalog is removed by"
                    + " this read.")
    @ApiResponse(responseCode = "200", description = "OK")
    @ApiResponse(responseCode = "400", description = "Invalid project ID")
    @ApiResponse(responseCode = "404", description = "Project not found, or it has no demand")
    @ApiResponse(responseCode = "503", description = "A service that is asked for skills, ratings or names does not answer: retry")
    @GetMapping("/teams")
    public TeamsResponse teams(
            @Parameter(hidden = true) AuthenticatedUser caller, @PathVariable UUID projectId) {
        return TeamsResponse.from(teams.find(projectId, Callers.ownerSubject(caller)));
    }

    @Operation(summary = "Narrow the demand to what a member does not bring",
            description = "Drops every competence the member meets at its minimum, by their ratings as they are now."
                    + " The demand is then for one person less, or for as many as it has competences left when that"
                    + " is fewer, and for at least one.")
    @ApiResponse(responseCode = "200", description = "OK")
    @ApiResponse(responseCode = "400", description = "Invalid request or project ID")
    @ApiResponse(responseCode = "404", description = "Project not found, it has no demand, or the employee is not in it")
    @ApiResponse(responseCode = "409", description = "Nothing changed: " + ProjectProblems.ALL_MET + ", "
            + ProjectProblems.NOTHING_MET + " or " + ProjectProblems.DEMAND_CHANGED)
    @ApiResponse(responseCode = "503", description = "A service that is asked for skills or ratings does not answer: retry")
    @PostMapping("/narrowing")
    public DemandResponse narrowDemand(
            @Parameter(hidden = true) AuthenticatedUser caller, @PathVariable UUID projectId,
            @Valid @RequestBody NarrowingRequest request) {
        return DemandResponse.from(demands.narrow(projectId, Callers.ownerSubject(caller), request.employeeId()));
    }

    @Operation(summary = "Remove the demand of a project owned by the caller")
    @ApiResponse(responseCode = "204", description = "No Content")
    @ApiResponse(responseCode = "400", description = "Invalid project ID")
    @ApiResponse(responseCode = "404", description = "Project not found, or it has no demand")
    @DeleteMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removeDemand(
            @Parameter(hidden = true) AuthenticatedUser caller, @PathVariable UUID projectId) {
        demands.remove(projectId, Callers.ownerSubject(caller));
    }
}
