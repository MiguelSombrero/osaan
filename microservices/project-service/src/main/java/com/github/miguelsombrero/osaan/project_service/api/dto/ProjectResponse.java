package com.github.miguelsombrero.osaan.project_service.api.dto;

import com.github.miguelsombrero.osaan.project_service.application.StaffedProject;
import io.swagger.v3.oas.annotations.media.Schema;

import java.util.List;
import java.util.UUID;

public record ProjectResponse(
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) UUID id,
        @Schema(minLength = 1, maxLength = 100, requiredMode = Schema.RequiredMode.REQUIRED) String name,
        @Schema(maxLength = 500, types = {"string", "null"}) String description,
        @Schema(minimum = "0", maximum = "10", requiredMode = Schema.RequiredMode.REQUIRED) int memberCount,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) List<MemberResponse> members) {

    public static ProjectResponse from(StaffedProject staffed) {
        List<MemberResponse> members = staffed.project().members().stream()
                .map(member -> MemberResponse.from(member, staffed.people().get(member.employeeId())))
                .toList();
        return new ProjectResponse(staffed.project().id(), staffed.project().details().name(),
                staffed.project().details().description(), members.size(), members);
    }
}
