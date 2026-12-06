package com.github.miguelsombrero.osaan.core.exception;

/**
 * A service this one depends on cannot be called now, for example because a circuit breaker is
 * open. The caller is answered 503. Its message stays in the log.
 */
public class ServiceUnavailableException extends RuntimeException {
    public ServiceUnavailableException(String message) {
        super(message);
    }
}
