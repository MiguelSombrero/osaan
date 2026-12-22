package com.github.miguelsombrero.osaan.employee_service.application.port;

import com.github.miguelsombrero.osaan.employee_service.domain.entity.Employee;

import java.util.List;
import java.util.UUID;

public interface ManageEmployeesPort {
    List<Employee> getEmployees(List<UUID> employeeIds);
    Employee getEmployeeByKeycloakId(String keycloakId);
    List<Employee> searchByName(String name);
    Employee saveEmployee(Employee employee);

    /**
     * Stores the name and email that a token carries, when they differ from the stored ones.
     *
     * @param identity the employee as the token describes them, whose keycloakId finds the stored one
     */
    Employee refreshEmployee(Employee identity);
}
