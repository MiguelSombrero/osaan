package com.github.miguelsombrero.osaan.project_service.api.dto;

import com.github.miguelsombrero.osaan.project_service.domain.Member;
import io.swagger.v3.oas.annotations.media.Schema;

import java.util.UUID;

public record AllocationResponse(
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) UUID employeeId,
        @Schema(minimum = "0", maximum = "100", multipleOf = 10, requiredMode = Schema.RequiredMode.REQUIRED) int allocation) {

    public static AllocationResponse from(Member member) {
        return new AllocationResponse(member.employeeId(), member.allocation().percent());
    }
}
