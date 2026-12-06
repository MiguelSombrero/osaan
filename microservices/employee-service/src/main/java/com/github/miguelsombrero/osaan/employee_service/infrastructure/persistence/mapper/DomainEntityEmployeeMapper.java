package com.github.miguelsombrero.osaan.employee_service.infrastructure.persistence.mapper;

import com.github.miguelsombrero.osaan.employee_service.domain.entity.Employee;
import com.github.miguelsombrero.osaan.employee_service.infrastructure.persistence.entity.EmployeeEntity;
import org.mapstruct.Mapper;

@Mapper(componentModel = "spring")
public interface DomainEntityEmployeeMapper {

    Employee entityToDomain(EmployeeEntity entity);

    EmployeeEntity domainToEntity(Employee domain);
}
