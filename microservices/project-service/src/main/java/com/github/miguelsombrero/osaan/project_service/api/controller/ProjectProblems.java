package com.github.miguelsombrero.osaan.project_service.api.controller;

import com.github.miguelsombrero.osaan.project_service.domain.AllocationCapacityExceededException;
import com.github.miguelsombrero.osaan.project_service.domain.DuplicateProjectNameException;
import com.github.miguelsombrero.osaan.project_service.domain.EmployeeAlreadyInProjectException;
import com.github.miguelsombrero.osaan.project_service.domain.InvalidAllocationException;
import com.github.miguelsombrero.osaan.project_service.domain.ProjectFullException;
import com.github.miguelsombrero.osaan.project_service.domain.UnknownEmployeeException;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.net.URI;

/** Each rule has a problem type of its own in `type`, which the UI translates without parsing the text. */
@Order(Ordered.HIGHEST_PRECEDENCE)
@RestControllerAdvice(assignableTypes = {ProjectController.class, ProjectMemberController.class})
class ProjectProblems {

    static final String NAME_DUPLICATE = "urn:osaan:problem:project-name-duplicate";
    static final String INVALID_ALLOCATION = "urn:osaan:problem:allocation-invalid";
    static final String UNKNOWN_EMPLOYEE = "urn:osaan:problem:employee-unknown";
    static final String PROJECT_FULL = "urn:osaan:problem:project-full";
    static final String ALREADY_IN_PROJECT = "urn:osaan:problem:employee-already-in-project";
    static final String CAPACITY_EXCEEDED = "urn:osaan:problem:allocation-capacity-exceeded";

    @ExceptionHandler(DuplicateProjectNameException.class)
    ProblemDetail duplicateName() {
        return problem(HttpStatus.CONFLICT, "A project with this name already exists", NAME_DUPLICATE);
    }

    @ExceptionHandler(InvalidAllocationException.class)
    ProblemDetail invalidAllocation() {
        return problem(HttpStatus.BAD_REQUEST, "An allocation is 0, 10, 20, …, 100 percent", INVALID_ALLOCATION);
    }

    @ExceptionHandler(UnknownEmployeeException.class)
    ProblemDetail unknownEmployee() {
        return problem(HttpStatus.NOT_FOUND, "No employee has this ID", UNKNOWN_EMPLOYEE);
    }

    @ExceptionHandler(ProjectFullException.class)
    ProblemDetail projectFull() {
        return problem(HttpStatus.CONFLICT, "A project holds at most ten employees", PROJECT_FULL);
    }

    @ExceptionHandler(EmployeeAlreadyInProjectException.class)
    ProblemDetail alreadyInProject() {
        return problem(HttpStatus.CONFLICT, "The employee is already in the project", ALREADY_IN_PROJECT);
    }

    @ExceptionHandler(AllocationCapacityExceededException.class)
    ProblemDetail capacityExceeded() {
        return problem(HttpStatus.CONFLICT, "The employee's allocations over all projects would exceed 100%", CAPACITY_EXCEEDED);
    }

    private static ProblemDetail problem(HttpStatus status, String detail, String type) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(status, detail);
        problem.setType(URI.create(type));
        return problem;
    }
}
