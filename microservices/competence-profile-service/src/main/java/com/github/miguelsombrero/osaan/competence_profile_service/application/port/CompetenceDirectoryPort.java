package com.github.miguelsombrero.osaan.competence_profile_service.application.port;

import com.github.miguelsombrero.osaan.competence_profile_service.application.model.Employee;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.Skill;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CompetenceDirectoryPort {

    Optional<Employee> getEmployeeByKeycloakId(String keycloakId);

    Employee createEmployee();

    /** Empty when the catalog has no skill with the ID. Any other failure is thrown. */
    Optional<Skill> findSkillById(UUID skillId);

    /** One call for all the IDs. An ID the catalog has no skill for is left out. Any other failure is thrown. */
    List<Skill> findSkillsByIds(Collection<UUID> skillIds);

    /** Empty when the catalog has no skill with the exact name. Any other failure is thrown. */
    Optional<Skill> findSkillByName(String name);

    List<Employee> getEmployees(List<UUID> employeeIds);
}
