package com.github.miguelsombrero.osaan.project_service.api.controller;

import com.github.miguelsombrero.osaan.project_service.api.dto.AvailabilityResponse;
import com.github.miguelsombrero.osaan.project_service.application.ProjectService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/v1/availability")
@SecurityRequirement(name = "bearer")
@Tag(name = "Availability")
@RequiredArgsConstructor
class AvailabilityController {

    static final int MAX_EMPLOYEES = 100;

    private final ProjectService projects;

    @Operation(summary = "How much of 100% each employee has free over all projects",
            description = "Only the total is told: never which projects or whose. To edit, the most a person can have in"
                    + " a project is their allocation there plus what is free. The answer can be stale by the time"
                    + " it is written: a write rechecks and answers 409.")
    @ApiResponse(responseCode = "200", description = "OK")
    @ApiResponse(responseCode = "400", description = "No employee IDs, invalid IDs or more than 100")
    @GetMapping
    public List<AvailabilityResponse> availability(@RequestParam List<UUID> employeeIds) {
        if (employeeIds.size() > MAX_EMPLOYEES) {
            throw new IllegalArgumentException("At most " + MAX_EMPLOYEES + " employees at a time");
        }
        return projects.availability(employeeIds).stream().map(AvailabilityResponse::from).toList();
    }
}
