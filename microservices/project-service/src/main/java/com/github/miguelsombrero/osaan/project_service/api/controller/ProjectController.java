package com.github.miguelsombrero.osaan.project_service.api.controller;

import com.github.miguelsombrero.osaan.core.security.AuthenticatedUser;
import com.github.miguelsombrero.osaan.project_service.api.dto.ProjectRequest;
import com.github.miguelsombrero.osaan.project_service.api.dto.ProjectResponse;
import com.github.miguelsombrero.osaan.project_service.application.ProjectService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.util.UriComponentsBuilder;

import java.net.URI;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/v1/projects")
@SecurityRequirement(name = "bearer")
@Tag(name = "Project")
@RequiredArgsConstructor
class ProjectController {

    private final ProjectService projects;

    @Operation(summary = "Create a project owned by the caller")
    @ApiResponse(responseCode = "201", description = "Created")
    @ApiResponse(responseCode = "400", description = "Invalid project details")
    @ApiResponse(responseCode = "409", description = "Name already in use (urn:osaan:problem:project-name-duplicate)")
    @PostMapping
    public ResponseEntity<ProjectResponse> createProject(
            @Parameter(hidden = true) AuthenticatedUser caller, @Valid @RequestBody ProjectRequest request) {
        ProjectResponse response = ProjectResponse.from(projects.create(Callers.ownerSubject(caller), request.details()));
        URI location = UriComponentsBuilder.fromPath("/v1/projects/{id}").build(response.id());
        return ResponseEntity.created(location).body(response);
    }

    @Operation(summary = "List all projects owned by the caller, with the names of their people")
    @ApiResponse(responseCode = "200", description = "OK")
    @ApiResponse(responseCode = "503", description = "employee-service does not answer, so the people cannot be named")
    @GetMapping
    public List<ProjectResponse> listProjects(@Parameter(hidden = true) AuthenticatedUser caller) {
        return projects.list(Callers.ownerSubject(caller)).stream().map(ProjectResponse::from).toList();
    }

    @Operation(summary = "Read a project owned by the caller")
    @ApiResponse(responseCode = "200", description = "OK")
    @ApiResponse(responseCode = "400", description = "Invalid project ID")
    @ApiResponse(responseCode = "404", description = "Project not found")
    @ApiResponse(responseCode = "503", description = "employee-service does not answer, so the people cannot be named")
    @GetMapping("/{id}")
    public ProjectResponse getProject(@Parameter(hidden = true) AuthenticatedUser caller, @PathVariable UUID id) {
        return ProjectResponse.from(projects.get(id, Callers.ownerSubject(caller)));
    }

    @Operation(summary = "Replace the name and description of a project owned by the caller")
    @ApiResponse(responseCode = "200", description = "OK")
    @ApiResponse(responseCode = "400", description = "Invalid project ID or details")
    @ApiResponse(responseCode = "404", description = "Project not found")
    @ApiResponse(responseCode = "409", description = "Name already in use (urn:osaan:problem:project-name-duplicate)")
    @ApiResponse(responseCode = "503", description = "employee-service does not answer, so the people cannot be named")
    @PatchMapping("/{id}")
    public ProjectResponse editProject(
            @Parameter(hidden = true) AuthenticatedUser caller, @PathVariable UUID id,
            @Valid @RequestBody ProjectRequest request) {
        return ProjectResponse.from(projects.edit(id, Callers.ownerSubject(caller), request.details()));
    }

    @Operation(summary = "Permanently delete a project owned by the caller, which frees its people's allocations")
    @ApiResponse(responseCode = "204", description = "No Content")
    @ApiResponse(responseCode = "400", description = "Invalid project ID")
    @ApiResponse(responseCode = "404", description = "Project not found")
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteProject(@Parameter(hidden = true) AuthenticatedUser caller, @PathVariable UUID id) {
        projects.delete(id, Callers.ownerSubject(caller));
    }
}
