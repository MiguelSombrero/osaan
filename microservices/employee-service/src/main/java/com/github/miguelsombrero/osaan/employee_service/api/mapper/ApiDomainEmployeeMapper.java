package com.github.miguelsombrero.osaan.employee_service.api.mapper;

import com.github.miguelsombrero.osaan.core.security.AuthenticatedUser;
import com.github.miguelsombrero.osaan.employee_service.api.dto.EmployeeDto;
import com.github.miguelsombrero.osaan.employee_service.domain.entity.Employee;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

@Mapper(componentModel = "spring")
public interface ApiDomainEmployeeMapper {
    EmployeeDto domainToApi(Employee domain);

    @Mapping(target = "id", ignore = true)
    Employee userToDomain(AuthenticatedUser user);
}
