package com.github.miguelsombrero.osaan.core.exception;

import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.HttpServerErrorException;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

import java.time.ZonedDateTime;

import static org.springframework.http.HttpStatus.*;

/**
 * Answers every failure of a controller as a ProblemDetail. The framework's own request errors
 * (malformed or invalid input) keep the 400 {@link ResponseEntityExceptionHandler} gives them.
 * The text of an exception never reaches the client, except a {@link ResourceNotFoundException}'s,
 * which a service writes for its callers: a SQL statement, a constraint name or the address and
 * body of a downstream answer stay in the log. Each failure is logged here, once.
 */
@Slf4j
@RestControllerAdvice
class GlobalControllerExceptionHandler extends ResponseEntityExceptionHandler {

    private static final String CONFLICT_DETAIL = "The request conflicts with existing data";

    @ExceptionHandler(UnknownSkillException.class)
    public ProblemDetail unknownSkill(UnknownSkillException ex) {
        ProblemDetail problem = createProblemDetail(NOT_FOUND, ex.getMessage(), ex);
        problem.setType(java.net.URI.create(UnknownSkillException.TYPE));
        problem.setProperty("missingSkillIds", ex.missingSkillIds());
        return problem;
    }

    @ExceptionHandler(ResourceNotFoundException.class)
    public ProblemDetail handleResourceNotFoundExceptions(ResourceNotFoundException ex) {
        return createProblemDetail(NOT_FOUND, ex.getMessage(), ex);
    }

    @ExceptionHandler(ForbiddenException.class)
    public ProblemDetail handleForbiddenExceptions(ForbiddenException ex) {
        return createProblemDetail(FORBIDDEN, "Access is denied", ex);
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
     * A service this one calls failed, did not answer in time, refused the connection or cannot be called
     * now. It fails visibly: an empty answer would look like "no results".
     */
    @ExceptionHandler({ResourceAccessException.class, HttpServerErrorException.class, ServiceUnavailableException.class})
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

    /** The framework's own errors, which the base class answers without logging them. */
    @Override
    protected ResponseEntity<Object> handleExceptionInternal(
            Exception ex, Object body, HttpHeaders headers, HttpStatusCode statusCode, WebRequest request) {
        // The type, not the message: the message quotes what the request sent
        logFailure(statusCode, ex.getClass().getSimpleName(), ex);
        return super.handleExceptionInternal(ex, body, headers, statusCode, request);
    }

    // Without the base class's own warning, which would be a second line for the request
    @Override
    protected ResponseEntity<Object> handleHttpRequestMethodNotSupported(
            HttpRequestMethodNotSupportedException ex, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        return handleExceptionInternal(ex, null, headers, status, request);
    }

    private void logFailure(HttpStatusCode status, String reason, Exception ex) {
        if (status.is5xxServerError()) {
            log.error("Returning HTTP status: {}, reason: {}", status, reason, ex);
        } else {
            log.warn("Returning HTTP status: {}, reason: {}", status, reason);
        }
    }

    private ProblemDetail createProblemDetail(HttpStatus httpStatus, String detail, Exception ex) {
        logFailure(httpStatus, ex.getMessage(), ex);

        ProblemDetail problemDetail = ProblemDetail.forStatus(httpStatus);
        problemDetail.setDetail(detail);
        problemDetail.setProperty("timestamp", ZonedDateTime.now());
        return problemDetail;
    }
}
