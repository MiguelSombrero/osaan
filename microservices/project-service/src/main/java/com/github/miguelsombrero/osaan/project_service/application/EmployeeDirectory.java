package com.github.miguelsombrero.osaan.project_service.application;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

/** The employees, who belong to employee-service. */
public interface EmployeeDirectory {

    /**
     * The employees with these IDs, in as few requests as possible. An ID no employee has is left out. When
     * employee-service does not answer this throws, since an empty list would say that nobody exists.
     */
    List<Person> find(Collection<UUID> employeeIds);
}
