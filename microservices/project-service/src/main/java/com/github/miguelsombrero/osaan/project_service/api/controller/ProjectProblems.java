package com.github.miguelsombrero.osaan.project_service.api.controller;

import com.github.miguelsombrero.osaan.project_service.api.dto.TeamRefusalResponse;
import com.github.miguelsombrero.osaan.project_service.domain.AllCompetencesMetException;
import com.github.miguelsombrero.osaan.project_service.domain.DemandChangedException;
import com.github.miguelsombrero.osaan.project_service.domain.NoCompetenceMetException;
import com.github.miguelsombrero.osaan.project_service.domain.AllocationCapacityExceededException;
import com.github.miguelsombrero.osaan.project_service.domain.RepeatedPersonException;
import com.github.miguelsombrero.osaan.project_service.domain.TeamRefusedException;
import com.github.miguelsombrero.osaan.project_service.domain.DuplicateProjectNameException;
import com.github.miguelsombrero.osaan.project_service.domain.EmployeeAlreadyInProjectException;
import com.github.miguelsombrero.osaan.project_service.domain.InvalidAllocationException;
import com.github.miguelsombrero.osaan.project_service.domain.ProjectFullException;
import com.github.miguelsombrero.osaan.project_service.domain.UnknownEmployeeException;
import com.github.miguelsombrero.osaan.project_service.domain.CompetenceCountException;
import com.github.miguelsombrero.osaan.project_service.domain.RepeatedSkillException;
import com.github.miguelsombrero.osaan.project_service.domain.InvalidRatingException;
import com.github.miguelsombrero.osaan.project_service.domain.InvalidPeopleException;
import com.github.miguelsombrero.osaan.project_service.domain.TooManyPeopleException;
import com.github.miguelsombrero.osaan.project_service.domain.UnknownSkillException;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.net.URI;

/** Each rule has a problem type of its own in `type`, which the UI translates without parsing the text. */
@Order(Ordered.HIGHEST_PRECEDENCE)
@RestControllerAdvice(assignableTypes = {ProjectController.class, ProjectMemberController.class,
        DemandController.class})
class ProjectProblems {

    static final String NAME_DUPLICATE = "urn:osaan:problem:project-name-duplicate";
    static final String INVALID_ALLOCATION = "urn:osaan:problem:allocation-invalid";
    static final String UNKNOWN_EMPLOYEE = "urn:osaan:problem:employee-unknown";
    static final String PROJECT_FULL = "urn:osaan:problem:project-full";
    static final String ALREADY_IN_PROJECT = "urn:osaan:problem:employee-already-in-project";
    static final String CAPACITY_EXCEEDED = "urn:osaan:problem:allocation-capacity-exceeded";
    static final String PERSON_REPEATED = "urn:osaan:problem:team-person-repeated";
    static final String TEAM_REFUSED = "urn:osaan:problem:team-refused";
    static final String COMPETENCE_COUNT = "urn:osaan:problem:demand-competence-count";
    static final String SKILL_REPEATED = "urn:osaan:problem:demand-skill-repeated";
    static final String INVALID_RATING = "urn:osaan:problem:demand-rating-invalid";
    static final String INVALID_PEOPLE = "urn:osaan:problem:demand-people-invalid";
    static final String TOO_MANY_PEOPLE = "urn:osaan:problem:demand-too-many-people";
    static final String UNKNOWN_SKILL = "urn:osaan:problem:demand-skill-unknown";
    static final String ALL_MET = "urn:osaan:problem:demand-all-met";
    static final String NOTHING_MET = "urn:osaan:problem:demand-nothing-met";
    static final String DEMAND_CHANGED = "urn:osaan:problem:demand-changed";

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

    @ExceptionHandler(RepeatedPersonException.class)
    ProblemDetail repeatedPerson() {
        return problem(HttpStatus.BAD_REQUEST, "A team names each person once", PERSON_REPEATED);
    }

    @ExceptionHandler(TeamRefusedException.class)
    ProblemDetail teamRefused(TeamRefusedException refused) {
        ProblemDetail problem = problem(HttpStatus.CONFLICT, "Nobody was added: some of the team cannot be", TEAM_REFUSED);
        problem.setProperty("refusals", refused.refusals().stream()
                .map(refusal -> new TeamRefusalResponse(refusal.employeeId(), switch (refusal.reason()) {
                    case ALREADY_IN_PROJECT -> ALREADY_IN_PROJECT;
                    case CAPACITY_EXCEEDED -> CAPACITY_EXCEEDED;
                }, refusal.free()))
                .toList());
        return problem;
    }

    @ExceptionHandler(CompetenceCountException.class)
    ProblemDetail competenceCount() {
        return problem(HttpStatus.BAD_REQUEST, "A demand has one to five competences", COMPETENCE_COUNT);
    }

    @ExceptionHandler(RepeatedSkillException.class)
    ProblemDetail repeatedSkill() {
        return problem(HttpStatus.BAD_REQUEST, "A demand names each skill once", SKILL_REPEATED);
    }

    @ExceptionHandler(InvalidRatingException.class)
    ProblemDetail invalidRating() {
        return problem(HttpStatus.BAD_REQUEST, "A minimum rating is 1, 2, 3, 4 or 5", INVALID_RATING);
    }

    @ExceptionHandler(InvalidPeopleException.class)
    ProblemDetail invalidPeople() {
        return problem(HttpStatus.BAD_REQUEST, "The number of people is a whole number from 1", INVALID_PEOPLE);
    }

    @ExceptionHandler(TooManyPeopleException.class)
    ProblemDetail tooManyPeople() {
        return problem(HttpStatus.BAD_REQUEST, "A demand is for at most as many people as it has competences", TOO_MANY_PEOPLE);
    }

    @ExceptionHandler(UnknownSkillException.class)
    ProblemDetail unknownSkill() {
        return problem(HttpStatus.NOT_FOUND, "No skill has this ID", UNKNOWN_SKILL);
    }

    @ExceptionHandler(AllCompetencesMetException.class)
    ProblemDetail allMet() {
        return problem(HttpStatus.CONFLICT, "The person meets every competence, so nothing is left to ask for", ALL_MET);
    }

    @ExceptionHandler(NoCompetenceMetException.class)
    ProblemDetail nothingMet() {
        return problem(HttpStatus.CONFLICT, "The person meets none of the competences", NOTHING_MET);
    }

    @ExceptionHandler(DemandChangedException.class)
    ProblemDetail demandChanged() {
        return problem(HttpStatus.CONFLICT, "The demand changed while it was being narrowed", DEMAND_CHANGED);
    }

    private static ProblemDetail problem(HttpStatus status, String detail, String type) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(status, detail);
        problem.setType(URI.create(type));
        return problem;
    }
}
