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

    Skill findSkillById(UUID skillId);

    Skill findSkillByName(String name);

    List<Employee> getEmployees(List<UUID> employeeIds);
}
