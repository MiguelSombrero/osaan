package com.github.miguelsombrero.osaan.project_service.api.controller;

import com.github.miguelsombrero.osaan.core.exception.ResourceNotFoundException;
import com.github.miguelsombrero.osaan.project_service.application.DemandSaving;
import com.github.miguelsombrero.osaan.project_service.application.DemandService;
import com.github.miguelsombrero.osaan.project_service.application.ProjectService;
import com.github.miguelsombrero.osaan.project_service.application.ProjectStaffing;
import com.github.miguelsombrero.osaan.project_service.application.TeamService;
import com.github.miguelsombrero.osaan.project_service.infrastructure.config.SecurityConfig;
import com.github.miguelsombrero.osaan.project_service.infrastructure.config.WebConfig;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.Import;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;

@EnableWebMvc
@EnableWebSecurity
@Import({ProjectController.class, ProjectMemberController.class, AvailabilityController.class, DemandController.class,
        ProjectProblems.class,
        ProjectService.class, ProjectStaffing.class, DemandService.class,
        DemandSaving.class, TeamService.class, SecurityConfig.class, WebConfig.class})
@ComponentScan(basePackageClasses = ResourceNotFoundException.class)
class ProjectMvcTestConfiguration {
}
