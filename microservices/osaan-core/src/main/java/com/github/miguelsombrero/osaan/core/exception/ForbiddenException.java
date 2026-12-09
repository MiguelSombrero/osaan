package com.github.miguelsombrero.osaan.core.exception;

/** The caller is known but may not touch this resource. Answered as 403; the message stays in the log. */
public class ForbiddenException extends RuntimeException {
    public ForbiddenException(String message) {
        super(message);
    }
}
