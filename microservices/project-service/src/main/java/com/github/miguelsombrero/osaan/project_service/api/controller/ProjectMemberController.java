package com.github.miguelsombrero.osaan.project_service.api.controller;

import com.github.miguelsombrero.osaan.core.security.AuthenticatedUser;
import com.github.miguelsombrero.osaan.project_service.api.dto.AddMemberRequest;
import com.github.miguelsombrero.osaan.project_service.api.dto.AllocationRequest;
import com.github.miguelsombrero.osaan.project_service.api.dto.AllocationResponse;
import com.github.miguelsombrero.osaan.project_service.api.dto.TeamRequest;
import com.github.miguelsombrero.osaan.project_service.application.ProjectService;
import com.github.miguelsombrero.osaan.project_service.domain.Allocation;
import com.github.miguelsombrero.osaan.project_service.domain.Member;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/v1/projects/{projectId}/members")
@SecurityRequirement(name = "bearer")
@Tag(name = "Project member")
@RequiredArgsConstructor
class ProjectMemberController {

    private static final String PROBLEMS = "Refused with the problem type in `type`: "
            + ProjectProblems.INVALID_ALLOCATION + ", ";

    private final ProjectService projects;

    @Operation(summary = "Add an employee to a project owned by the caller, owner included")
    @ApiResponse(responseCode = "201", description = "Created")
    @ApiResponse(responseCode = "400", description = PROBLEMS + "or invalid IDs")
    @ApiResponse(responseCode = "404", description = "Project not found, or no such employee (" + ProjectProblems.UNKNOWN_EMPLOYEE + ")")
    @ApiResponse(responseCode = "409", description = ProjectProblems.PROJECT_FULL + ", " + ProjectProblems.ALREADY_IN_PROJECT
            + " or " + ProjectProblems.CAPACITY_EXCEEDED)
    @ApiResponse(responseCode = "503", description = "employee-service does not answer, so the employee cannot be checked: retry")
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public AllocationResponse addMember(
            @Parameter(hidden = true) AuthenticatedUser caller, @PathVariable UUID projectId,
            @Valid @RequestBody AddMemberRequest request) {
        return AllocationResponse.from(projects.addMember(
                projectId, Callers.ownerSubject(caller), request.employeeId(), Allocation.of(request.allocation())));
    }

    @Operation(summary = "Add several employees to a project owned by the caller, all of them or none")
    @ApiResponse(responseCode = "201", description = "Created")
    @ApiResponse(responseCode = "400", description = PROBLEMS + ProjectProblems.PERSON_REPEATED
            + ", or no members, more than ten or invalid IDs")
    @ApiResponse(responseCode = "404", description = "Project not found, or no such employee (" + ProjectProblems.UNKNOWN_EMPLOYEE + ")")
    @ApiResponse(responseCode = "409", description = ProjectProblems.PROJECT_FULL + ": the team does not fit the places left, or "
            + ProjectProblems.TEAM_REFUSED + ", whose `refusals` name everyone concerned")
    @ApiResponse(responseCode = "503", description = "employee-service does not answer, so the employees cannot be checked: retry")
    @PostMapping("/team")
    @ResponseStatus(HttpStatus.CREATED)
    public List<AllocationResponse> addTeam(
            @Parameter(hidden = true) AuthenticatedUser caller, @PathVariable UUID projectId,
            @Valid @RequestBody TeamRequest request) {
        List<Member> team = request.members().stream()
                .map(member -> new Member(member.employeeId(), Allocation.of(member.allocation())))
                .toList();
        return projects.addTeam(projectId, Callers.ownerSubject(caller), team).stream()
                .map(AllocationResponse::from)
                .toList();
    }

    @Operation(summary = "Change the allocation of an employee in a project owned by the caller")
    @ApiResponse(responseCode = "200", description = "OK")
    @ApiResponse(responseCode = "400", description = PROBLEMS + "or invalid IDs")
    @ApiResponse(responseCode = "404", description = "Project or employee in the project not found")
    @ApiResponse(responseCode = "409", description = ProjectProblems.CAPACITY_EXCEEDED
            + ": the old allocation stays")
    @PatchMapping("/{employeeId}")
    public AllocationResponse changeAllocation(
            @Parameter(hidden = true) AuthenticatedUser caller, @PathVariable UUID projectId,
            @PathVariable UUID employeeId, @Valid @RequestBody AllocationRequest request) {
        return AllocationResponse.from(projects.changeAllocation(
                projectId, Callers.ownerSubject(caller), employeeId, Allocation.of(request.allocation())));
    }

    @Operation(summary = "Remove an employee from a project owned by the caller, which frees their allocation")
    @ApiResponse(responseCode = "204", description = "No Content")
    @ApiResponse(responseCode = "400", description = "Invalid IDs")
    @ApiResponse(responseCode = "404", description = "Project or employee in the project not found")
    @DeleteMapping("/{employeeId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removeMember(
            @Parameter(hidden = true) AuthenticatedUser caller, @PathVariable UUID projectId,
            @PathVariable UUID employeeId) {
        projects.removeMember(projectId, Callers.ownerSubject(caller), employeeId);
    }
}
