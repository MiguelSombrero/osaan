package com.github.miguelsombrero.osaan.competence_profile_service.application.model;

import java.util.List;
import java.util.UUID;

public record EmployeeCompetences(UUID employeeId, List<CompetenceDetail> competences) {}
