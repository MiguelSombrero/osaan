package com.github.miguelsombrero.osaan.skill_catalog_service.api.controller;

import com.github.miguelsombrero.osaan.core.exception.ResourceNotFoundException;
import com.github.miguelsombrero.osaan.skill_catalog_service.api.mapper.ApiDomainSkillMapperImpl;
import com.github.miguelsombrero.osaan.skill_catalog_service.infrastructure.config.SecurityConfig;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.Import;
import org.springframework.data.web.config.EnableSpringDataWebSupport;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;

// The controllers with their real security chain and error handling
@EnableWebMvc
@EnableWebSecurity
@EnableSpringDataWebSupport
@Import({SkillController.class, AdminSkillController.class, SkillProblems.class, ApiDomainSkillMapperImpl.class, SecurityConfig.class})
@ComponentScan(basePackageClasses = ResourceNotFoundException.class)
class SkillMvcTestConfiguration {
}
