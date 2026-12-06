package com.github.miguelsombrero.osaan.core.exception;

import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

import java.time.ZonedDateTime;

import static org.springframework.http.HttpStatus.*;

/**
 * Answers every failure of a controller as a ProblemDetail. The framework's own request errors
 * (malformed or invalid input) keep the 400 {@link ResponseEntityExceptionHandler} gives them.
 * The text of an exception never reaches the client, except a {@link ResourceNotFoundException}'s,
 * which a service writes for its callers: a SQL statement, a constraint name or the address and
 * body of a downstream answer stay in the log.
 */
@Slf4j
@RestControllerAdvice
class GlobalControllerExceptionHandler extends ResponseEntityExceptionHandler {

    private static final String CONFLICT_DETAIL = "The request conflicts with existing data";

    @ExceptionHandler(ResourceNotFoundException.class)
    public ProblemDetail handleResourceNotFoundExceptions(ResourceNotFoundException ex) {
        return createProblemDetail(NOT_FOUND, ex.getMessage(), ex);
    }

    /**
     * A service this one calls refused the request. Authentication, access, missing and conflicting
     * answers mean the same to this service's caller; any other 4xx is a request this service
     * should not have sent, so it is the caller's 400.
     */
    @ExceptionHandler(HttpClientErrorException.class)
    public ProblemDetail handleHttpClientErrorExceptionExceptions(HttpClientErrorException ex) {
        return switch (ex.getStatusCode().value()) {
            case 401 -> createProblemDetail(UNAUTHORIZED, "Authentication is required", ex);
            case 403 -> createProblemDetail(FORBIDDEN, "Access is denied", ex);
            case 404 -> createProblemDetail(NOT_FOUND, "The requested resource was not found", ex);
            case 409 -> createProblemDetail(CONFLICT, CONFLICT_DETAIL, ex);
            default -> createProblemDetail(BAD_REQUEST, "The request was rejected", ex);
        };
    }

    /**
     * A service this one calls did not answer in time, refused the connection or cannot be called
     * now. It fails visibly: an empty answer would look like "no results".
     */
    @ExceptionHandler({ResourceAccessException.class, ServiceUnavailableException.class})
    public ProblemDetail handleDownstreamNotAnswering(RuntimeException ex) {
        return createProblemDetail(SERVICE_UNAVAILABLE, "A service this one depends on is not answering", ex);
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ProblemDetail handleIllegalArgumentExceptions(IllegalArgumentException ex) {
        return createProblemDetail(BAD_REQUEST, "The request contains invalid data", ex);
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ProblemDetail handleDataIntegrityViolationExceptions(DataIntegrityViolationException ex) {
        return createProblemDetail(CONFLICT, CONFLICT_DETAIL, ex);
    }

    @ExceptionHandler(Exception.class)
    public ProblemDetail handleGenericExceptions(Exception ex) {
        // Spring Data JDBC wraps what the database raised, so look for a violation behind it
        for (Throwable cause = ex.getCause(); cause != null && cause != cause.getCause(); cause = cause.getCause()) {
            if (cause instanceof DataIntegrityViolationException violation) {
                return handleDataIntegrityViolationExceptions(violation);
            }
        }
        return createProblemDetail(INTERNAL_SERVER_ERROR, "An unexpected error occurred", ex);
    }

    private ProblemDetail createProblemDetail(HttpStatus httpStatus, String detail, Exception ex) {
        if (httpStatus.is5xxServerError()) {
            log.error("Returning HTTP status: {}, message: {}", httpStatus, ex.getMessage(), ex);
        } else {
            log.warn("Returning HTTP status: {}, message: {}", httpStatus, ex.getMessage());
        }

        ProblemDetail problemDetail = ProblemDetail.forStatus(httpStatus);
        problemDetail.setDetail(detail);
        problemDetail.setProperty("timestamp", ZonedDateTime.now());
        return problemDetail;
    }
}
