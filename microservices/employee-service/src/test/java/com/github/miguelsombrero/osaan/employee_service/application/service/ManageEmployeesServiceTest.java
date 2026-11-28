package com.github.miguelsombrero.osaan.employee_service.application.service;

import com.github.miguelsombrero.osaan.core.exception.ResourceNotFoundException;
import com.github.miguelsombrero.osaan.employee_service.domain.entity.Employee;
import com.github.miguelsombrero.osaan.employee_service.domain.repository.EmployeeRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ManageEmployeesServiceTest {

    private static final Employee EMPLOYEE = new Employee(
            UUID.fromString("48f8ccb9-9c41-456f-b56b-5f79e147573b"),
            "Ada", "Lovelace", "ada@example.com", "employee-subject"
    );

    @Mock
    private EmployeeRepository repository;

    @InjectMocks
    private ManageEmployeesService service;

    @Test
    void getEmployeesReturnsRepositoryMatches() {
        List<UUID> ids = List.of(EMPLOYEE.id(), UUID.randomUUID());
        when(repository.findAllById(ids)).thenReturn(List.of(EMPLOYEE));

        assertThat(service.getEmployees(ids)).containsExactly(EMPLOYEE);
    }

    @Test
    void getEmployeeByKeycloakIdReturnsRepositoryMatch() {
        when(repository.findByKeycloakId(EMPLOYEE.keycloakId())).thenReturn(Optional.of(EMPLOYEE));

        assertThat(service.getEmployeeByKeycloakId(EMPLOYEE.keycloakId())).isEqualTo(EMPLOYEE);
    }

    @Test
    void getEmployeeByKeycloakIdThrowsWhenUnknown() {
        when(repository.findByKeycloakId("unknown-subject")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.getEmployeeByKeycloakId("unknown-subject"))
                .isInstanceOf(ResourceNotFoundException.class)
                .hasMessage("Employee not found");
    }

    @Test
    void saveEmployeeReturnsEmployeeWithGeneratedId() {
        Employee newEmployee = new Employee(null, "Ada", "Lovelace", "ada@example.com", "employee-subject");
        when(repository.save(newEmployee)).thenReturn(EMPLOYEE);

        assertThat(service.saveEmployee(newEmployee)).isEqualTo(EMPLOYEE);
    }
}
