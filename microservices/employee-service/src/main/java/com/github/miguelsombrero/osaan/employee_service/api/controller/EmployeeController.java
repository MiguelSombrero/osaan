package com.github.miguelsombrero.osaan.employee_service.api.controller;

import com.github.miguelsombrero.osaan.core.security.AuthenticatedUser;
import com.github.miguelsombrero.osaan.employee_service.api.dto.EmployeeDirectoryEntry;
import com.github.miguelsombrero.osaan.employee_service.api.dto.EmployeeDto;
import com.github.miguelsombrero.osaan.employee_service.api.mapper.ApiDomainEmployeeMapper;
import com.github.miguelsombrero.osaan.employee_service.application.port.ManageEmployeesPort;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.util.UriComponentsBuilder;

import java.net.URI;
import java.util.List;
import java.util.UUID;

@Slf4j
@RestController
@RequestMapping("/v1/employees")
@SecurityRequirement(name = "bearer")
@Tag(name = "Employee", description = "REST API for operations on employees")
class EmployeeController {

    private final ManageEmployeesPort manageEmployeesPort;
    private final ApiDomainEmployeeMapper apiMapper;

    public EmployeeController(ManageEmployeesPort manageEmployeesPort, ApiDomainEmployeeMapper apiMapper) {
        this.manageEmployeesPort = manageEmployeesPort;
        this.apiMapper = apiMapper;
    }

    @Operation(
            summary = "Create Employee",
            description = "Creates the caller as an employee, from the Keycloak ID, name and email in the caller's"
                    + " token, and returns the created employee with generated ID.")
    @ApiResponse(responseCode = "201", description = "Created")
    @ApiResponse(responseCode = "400", description = "Bad Request")
    @ApiResponse(responseCode = "409", description = "An employee with this email or Keycloak ID exists")
    @PostMapping
    public ResponseEntity<EmployeeDto> createEmployee(@Parameter(hidden = true) AuthenticatedUser caller) {
        if (!hasIdentity(caller)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "The token lacks the subject, given_name, family_name or email claim");
        }
        EmployeeDto savedEmployee = apiMapper.domainToApi(
                manageEmployeesPort.saveEmployee(apiMapper.userToDomain(caller))
        );
        URI location = UriComponentsBuilder.fromPath("/v1/employees/{keycloakId}")
                .encode()
                .buildAndExpand(savedEmployee.getKeycloakId())
                .toUri();
        return ResponseEntity.created(location).body(savedEmployee);
    }

    @Operation(
            summary = "Get Employees",
            description = "Get employees by their IDs.")
    @ApiResponse(responseCode = "200", description = "OK")
    @ApiResponse(responseCode = "400", description = "Bad Request")
    @GetMapping
    public List<EmployeeDto> getEmployees(@RequestParam List<UUID> employeeIds) {
        return manageEmployeesPort.getEmployees(employeeIds).stream()
                .map(apiMapper::domainToApi)
                .toList();
    }

    @Operation(summary = "Find employees by name", description = "Returns up to 20 names and emails, for managers.")
    @ApiResponse(responseCode = "200", description = "OK")
    @ApiResponse(responseCode = "400", description = "Invalid name")
    @GetMapping("/by-name")
    public List<EmployeeDirectoryEntry> searchByName(@RequestParam @NotBlank @Size(max = 100) String name) {
        return manageEmployeesPort.searchByName(name.strip()).stream()
                .map(EmployeeDirectoryEntry::from)
                .toList();
    }

    @Operation(
            summary = "Get Employee",
            description = "Get employee by Keycloak ID. When the caller reads their own record, the first name,"
                    + " last name and email in the caller's token replace the stored ones, so that the record"
                    + " follows a change in Keycloak.")
    @ApiResponse(responseCode = "200", description = "OK")
    @ApiResponse(responseCode = "404", description = "Not Found")
    @ApiResponse(responseCode = "409", description = "The email in the token belongs to another employee")
    @GetMapping("/{keycloakId}")
    public EmployeeDto getEmployee(@PathVariable String keycloakId, @Parameter(hidden = true) @AuthenticationPrincipal Jwt caller) {
        if (caller != null && keycloakId.equals(caller.getSubject())) {
            AuthenticatedUser user = new AuthenticatedUser(caller.getSubject(), caller.getClaimAsString("given_name"),
                    caller.getClaimAsString("family_name"), caller.getClaimAsString("email"));
            if (hasIdentity(user)) {
                return apiMapper.domainToApi(manageEmployeesPort.refreshEmployee(apiMapper.userToDomain(user)));
            }
        }
        return apiMapper.domainToApi(manageEmployeesPort.getEmployeeByKeycloakId(keycloakId));
    }

    private static boolean hasIdentity(AuthenticatedUser user) {
        return StringUtils.hasText(user.keycloakId()) && StringUtils.hasText(user.firstName())
                && StringUtils.hasText(user.lastName()) && StringUtils.hasText(user.email());
    }
}
