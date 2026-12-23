package com.github.miguelsombrero.osaan.project_service.api.dto;

import com.github.miguelsombrero.osaan.project_service.domain.Project;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

public record TeamRequest(
        @NotNull @Size(min = 1, max = Project.MAX_MEMBERS) List<@Valid @NotNull AddMemberRequest> members) {
}
