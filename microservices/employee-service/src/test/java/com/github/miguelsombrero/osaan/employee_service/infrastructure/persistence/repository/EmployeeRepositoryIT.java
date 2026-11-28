package com.github.miguelsombrero.osaan.employee_service.infrastructure.persistence.repository;

import com.github.miguelsombrero.osaan.employee_service.TestcontainersConfiguration;
import com.github.miguelsombrero.osaan.employee_service.domain.entity.Employee;
import com.github.miguelsombrero.osaan.employee_service.domain.repository.EmployeeRepository;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@Import(TestcontainersConfiguration.class)
@Transactional
class EmployeeRepositoryIT {

    @Autowired
    private EmployeeRepository repository;

    @Autowired
    private EntityManager entityManager;

    @Test
    void saveAndFindByKeycloakIdRoundTripsEmployeeFields() {
        Employee employee = new Employee(null, "Ada", "Lovelace", "ada@example.com", "employee-ada");
        Employee saved = repository.save(employee);

        assertThat(saved.id()).isNotNull();
        flushAndClear();

        Employee expected = new Employee(saved.id(), "Ada", "Lovelace", "ada@example.com", "employee-ada");
        assertThat(saved).isEqualTo(expected);
        assertThat(repository.findByKeycloakId("employee-ada")).contains(expected);
    }

    @Test
    void findByKeycloakIdReturnsEmptyForUnknownSubject() {
        assertThat(repository.findByKeycloakId("unknown-subject")).isEmpty();
    }

    @Test
    void findAllByIdReturnsOnlyMatchingEmployees() {
        Employee ada = repository.save(new Employee(null, "Ada", "Lovelace", "ada@example.com", "employee-ada"));
        Employee grace = repository.save(new Employee(null, "Grace", "Hopper", "grace@example.com", "employee-grace"));
        repository.save(new Employee(null, "Katherine", "Johnson", "katherine@example.com", "employee-katherine"));
        flushAndClear();

        assertThat(repository.findAllById(List.of(ada.id(), UUID.randomUUID(), grace.id())))
                .containsExactlyInAnyOrder(ada, grace);
    }

    private void flushAndClear() {
        entityManager.flush();
        entityManager.clear();
    }
}
