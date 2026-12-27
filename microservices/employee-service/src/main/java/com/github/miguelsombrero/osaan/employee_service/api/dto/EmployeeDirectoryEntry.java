package com.github.miguelsombrero.osaan.employee_service.api.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import com.github.miguelsombrero.osaan.employee_service.domain.entity.Employee;

import java.util.UUID;

public record EmployeeDirectoryEntry(
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) UUID id,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String firstName,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String lastName,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String email) {
    public static EmployeeDirectoryEntry from(Employee employee) {
        return new EmployeeDirectoryEntry(employee.id(), employee.firstName(), employee.lastName(), employee.email());
    }
}
