package com.github.miguelsombrero.osaan.employee_service.infrastructure.persistence.repository;

import com.github.miguelsombrero.osaan.employee_service.infrastructure.persistence.entity.EmployeeEntity;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.ListCrudRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

interface JpaEmployeeRepository extends ListCrudRepository<EmployeeEntity, UUID> {
    @Query("""
            SELECT employee FROM employees employee
            WHERE locate(lower(:name), lower(concat(employee.firstName, ' ', employee.lastName))) > 0
            ORDER BY lower(employee.lastName), lower(employee.firstName), employee.id
            """)
    List<EmployeeEntity> searchByName(String name, Pageable page);

    Optional<EmployeeEntity> findByKeycloakId(String keycloakId);
}
