package com.github.miguelsombrero.osaan.employee_service.api.controller;

import com.github.miguelsombrero.osaan.core.exception.ResourceNotFoundException;
import com.github.miguelsombrero.osaan.employee_service.api.mapper.ApiDomainEmployeeMapperImpl;
import com.github.miguelsombrero.osaan.employee_service.infrastructure.config.SecurityConfig;
import com.github.miguelsombrero.osaan.employee_service.infrastructure.config.WebConfig;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.Import;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;

@EnableWebMvc
@EnableWebSecurity
@Import({EmployeeController.class, ApiDomainEmployeeMapperImpl.class, SecurityConfig.class, WebConfig.class})
@ComponentScan(basePackageClasses = ResourceNotFoundException.class)
class EmployeeMvcTestConfiguration {
}
