package com.github.miguelsombrero.osaan.employee_service.api.dto;

import com.github.miguelsombrero.osaan.employee_service.domain.entity.Employee;

import java.util.UUID;

public record EmployeeDirectoryEntry(UUID id, String firstName, String lastName, String email) {
    public static EmployeeDirectoryEntry from(Employee employee) {
        return new EmployeeDirectoryEntry(employee.id(), employee.firstName(), employee.lastName(), employee.email());
    }
}
