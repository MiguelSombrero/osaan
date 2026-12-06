package com.github.miguelsombrero.osaan.employee_service.application.service;

import com.github.miguelsombrero.osaan.core.exception.ResourceNotFoundException;
import com.github.miguelsombrero.osaan.employee_service.domain.entity.Employee;
import com.github.miguelsombrero.osaan.employee_service.domain.repository.EmployeeRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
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
    void getEmployeeByKeycloakId_returnsTheRepositoryMatch() {
        when(repository.findByKeycloakId(EMPLOYEE.keycloakId())).thenReturn(Optional.of(EMPLOYEE));

        assertThat(service.getEmployeeByKeycloakId(EMPLOYEE.keycloakId())).isEqualTo(EMPLOYEE);
    }

    @Test
    void getEmployeeByKeycloakId_unknownId_throwsResourceNotFound() {
        when(repository.findByKeycloakId("unknown-subject")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.getEmployeeByKeycloakId("unknown-subject"))
                .isInstanceOf(ResourceNotFoundException.class)
                .hasMessage("Employee not found");
    }

    @Test
    void refreshEmployee_changedEmailAndName_savesThemOnTheSameEmployee() {
        when(repository.findByKeycloakId(EMPLOYEE.keycloakId())).thenReturn(Optional.of(EMPLOYEE));
        Employee fromToken = new Employee(null, "Augusta", "King", "augusta@example.com", EMPLOYEE.keycloakId());
        Employee updated = new Employee(EMPLOYEE.id(), "Augusta", "King", "augusta@example.com", EMPLOYEE.keycloakId());
        when(repository.save(updated)).thenReturn(updated);

        assertThat(service.refreshEmployee(fromToken)).isEqualTo(updated);
    }

    @Test
    void refreshEmployee_nothingChanged_savesNothing() {
        when(repository.findByKeycloakId(EMPLOYEE.keycloakId())).thenReturn(Optional.of(EMPLOYEE));
        Employee fromToken = new Employee(null, "Ada", "Lovelace", "ada@example.com", EMPLOYEE.keycloakId());

        assertThat(service.refreshEmployee(fromToken)).isEqualTo(EMPLOYEE);

        verify(repository, never()).save(any());
    }

    @Test
    void refreshEmployee_unknownEmployee_throwsResourceNotFound() {
        when(repository.findByKeycloakId("unknown-subject")).thenReturn(Optional.empty());
        Employee fromToken = new Employee(null, "Ada", "Lovelace", "ada@example.com", "unknown-subject");

        assertThatThrownBy(() -> service.refreshEmployee(fromToken))
                .isInstanceOf(ResourceNotFoundException.class);
    }
}
