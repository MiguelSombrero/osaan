package com.github.miguelsombrero.osaan.skill_catalog_service.api.controller;

import com.github.miguelsombrero.osaan.skill_catalog_service.domain.exception.SkillAlreadyApprovedException;
import com.github.miguelsombrero.osaan.skill_catalog_service.domain.exception.SkillAwaitsReviewException;
import com.github.miguelsombrero.osaan.skill_catalog_service.domain.exception.SkillWaitingLimitException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.net.URI;
import java.time.ZonedDateTime;

/** Each rule has a problem type of its own in `type`, which a UI translates without parsing the text. */
@Slf4j
@Order(Ordered.HIGHEST_PRECEDENCE)
@RestControllerAdvice(assignableTypes = {SkillController.class, AdminSkillController.class})
class SkillProblems {

    static final String WAITING_LIMIT = "urn:osaan:problem:skill-waiting-limit";
    static final String AWAITS_REVIEW = "urn:osaan:problem:skill-awaits-review";

    static final String ALREADY_APPROVED = "urn:osaan:problem:skill-already-approved";

    @ExceptionHandler(SkillAlreadyApprovedException.class)
    ProblemDetail alreadyApproved() {
        return conflict("The skill is already approved", ALREADY_APPROVED);
    }

    @ExceptionHandler(SkillWaitingLimitException.class)
    ProblemDetail waitingLimit() {
        return conflict("A person has at most 20 skills waiting for approval", WAITING_LIMIT);
    }

    @ExceptionHandler(SkillAwaitsReviewException.class)
    ProblemDetail awaitsReview() {
        return conflict("A skill with this name is waiting for a decision", AWAITS_REVIEW);
    }

    private ProblemDetail conflict(String detail, String type) {
        log.warn("Returning HTTP status: {}, reason: {}", HttpStatus.CONFLICT, type);
        ProblemDetail problem = ProblemDetail.forStatus(HttpStatus.CONFLICT);
        problem.setType(URI.create(type));
        problem.setDetail(detail);
        problem.setProperty("timestamp", ZonedDateTime.now());
        return problem;
    }
}
