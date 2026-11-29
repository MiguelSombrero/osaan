package com.github.miguelsombrero.osaan.competence_matching_service.api.controller;

import com.github.miguelsombrero.osaan.competence_matching_service.api.mapper.ApiDomainSubscriptionMapperImpl;
import com.github.miguelsombrero.osaan.competence_matching_service.infrastructure.config.SecurityConfig;
import com.github.miguelsombrero.osaan.core.exception.ResourceNotFoundException;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.Import;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;

// The controller with its real security chain and error handling
@EnableWebMvc
@EnableWebSecurity
@Import({SubscriptionController.class, ApiDomainSubscriptionMapperImpl.class, SecurityConfig.class})
@ComponentScan(basePackageClasses = ResourceNotFoundException.class)
class SubscriptionMvcTestConfiguration {
}
