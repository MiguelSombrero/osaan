package com.github.miguelsombrero.osaan.competence_profile_service.api.controller;

import com.github.miguelsombrero.osaan.competence_profile_service.api.mapper.ApiDomainCompetenceMapperImpl;
import com.github.miguelsombrero.osaan.competence_profile_service.infrastructure.config.OpenApiConfig;
import com.github.miguelsombrero.osaan.competence_profile_service.infrastructure.config.SecurityConfig;
import com.github.miguelsombrero.osaan.core.exception.ResourceNotFoundException;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.FilterType;
import org.springframework.context.annotation.Import;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;

// The controller with its real security chain, argument resolver and error handling
@EnableWebMvc
@EnableWebSecurity
@Import({CompetenceController.class, ApiDomainCompetenceMapperImpl.class})
@ComponentScan(basePackageClasses = ResourceNotFoundException.class)
@ComponentScan(basePackageClasses = SecurityConfig.class,
        excludeFilters = @ComponentScan.Filter(type = FilterType.ASSIGNABLE_TYPE, classes = OpenApiConfig.class))
class CompetenceMvcTestConfiguration {
}
