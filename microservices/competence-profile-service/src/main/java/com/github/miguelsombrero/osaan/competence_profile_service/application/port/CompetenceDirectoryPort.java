package com.github.miguelsombrero.osaan.competence_profile_service.application.port;

import com.github.miguelsombrero.osaan.competence_profile_service.application.model.Employee;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.Skill;
import com.github.miguelsombrero.osaan.core.security.AuthenticatedUser;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CompetenceDirectoryPort {

    Optional<Employee> getEmployeeByKeycloakId(String keycloakId);

    Employee createEmployee(AuthenticatedUser user);

    /** Empty when the catalog has no skill with the ID. Any other failure is thrown. */
    Optional<Skill> findSkillById(UUID skillId);

    /** Empty when the catalog has no skill with the exact name. Any other failure is thrown. */
    Optional<Skill> findSkillByName(String name);

    List<Employee> getEmployees(List<UUID> employeeIds);
}
