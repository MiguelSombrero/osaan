package com.github.miguelsombrero.osaan.employee_service.infrastructure.persistence.repository;

import com.github.miguelsombrero.osaan.employee_service.TestcontainersConfiguration;
import com.github.miguelsombrero.osaan.employee_service.domain.entity.Employee;
import com.github.miguelsombrero.osaan.employee_service.domain.repository.EmployeeRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;

import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

// Each test saves rows of its own, so tests share the database without cleaning it
@SpringBootTest
@Import(TestcontainersConfiguration.class)
class EmployeeRepositoryIT {

    @Autowired
    private EmployeeRepository repository;

    @Test
    void findByKeycloakId_savedEmployee_returnsEveryField() {
        Employee unsaved = employee("Ada", "Lovelace");
        Employee saved = repository.save(unsaved);

        Employee expected = new Employee(saved.id(), "Ada", "Lovelace", unsaved.email(), unsaved.keycloakId());
        assertThat(saved.id()).isNotNull();
        assertThat(saved).isEqualTo(expected);
        assertThat(repository.findByKeycloakId(unsaved.keycloakId())).contains(expected);
    }

    @Test
    void save_employeeWithId_updatesTheRowInsteadOfAddingOne() {
        Employee saved = repository.save(employee("Ada", "Lovelace"));
        String newEmail = UUID.randomUUID() + "@example.com";

        repository.save(new Employee(saved.id(), "Augusta", "King", newEmail, saved.keycloakId()));

        assertThat(repository.findAllById(List.of(saved.id())))
                .containsExactly(new Employee(saved.id(), "Augusta", "King", newEmail, saved.keycloakId()));
        assertThat(repository.findByKeycloakId(saved.keycloakId()))
                .map(Employee::id).contains(saved.id());
    }

    @Test
    void findAllById_returnsOnlyTheMatchingEmployees() {
        Employee ada = repository.save(employee("Ada", "Lovelace"));
        Employee grace = repository.save(employee("Grace", "Hopper"));
        repository.save(employee("Katherine", "Johnson"));

        assertThat(repository.findAllById(List.of(ada.id(), UUID.randomUUID(), grace.id())))
                .containsExactlyInAnyOrder(ada, grace);
    }

    @Test
    void searchByName_matchesCaseInsensitivelyOverTheFullName() {
        Employee match = repository.save(employee("Aurelia", "Westfield"));
        repository.save(employee("Westfield", "Aurelia"));

        assertThat(repository.searchByName("ELIA WEST")).containsExactly(match);
        assertThat(repository.searchByName("%")).isEmpty();
    }

    /** An unsaved employee whose email and subject, both unique columns, no other test uses. */
    private static Employee employee(String firstName, String lastName) {
        String unique = UUID.randomUUID().toString();
        return new Employee(null, firstName, lastName, unique + "@example.com", "employee-" + unique);
    }
}
