package com.github.miguelsombrero.osaan.project_service.api.dto;

import com.github.miguelsombrero.osaan.project_service.application.Person;
import com.github.miguelsombrero.osaan.project_service.domain.Member;
import io.swagger.v3.oas.annotations.media.Schema;

import java.util.UUID;

public record MemberResponse(
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) UUID employeeId,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String firstName,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String lastName,
        @Schema(minimum = "0", maximum = "100", multipleOf = 10, requiredMode = Schema.RequiredMode.REQUIRED) int allocation) {

    // employee-service deletes nobody, so a missing person is a lookup that failed to name them, not a gap to hide
    static MemberResponse from(Member member, Person person) {
        return new MemberResponse(member.employeeId(),
                person == null ? "" : person.firstName(), person == null ? "" : person.lastName(),
                member.allocation().percent());
    }
}
