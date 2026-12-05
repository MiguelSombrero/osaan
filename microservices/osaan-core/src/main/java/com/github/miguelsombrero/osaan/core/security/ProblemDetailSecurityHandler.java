package com.github.miguelsombrero.osaan.core.security;

import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.converter.json.JacksonJsonHttpMessageConverter;
import org.springframework.http.server.ServletServerHttpResponse;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.InsufficientAuthenticationException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.oauth2.server.resource.web.BearerTokenAuthenticationEntryPoint;
import org.springframework.security.oauth2.server.resource.web.access.BearerTokenAccessDeniedHandler;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.security.web.csrf.CsrfException;

import java.io.IOException;
import java.net.URI;
import java.time.ZonedDateTime;

/**
 * Answers a security filter chain's 401 and 403 with the status and WWW-Authenticate challenge
 * of Spring Security's bearer token handlers, and a ProblemDetail body like every other error.
 *
 * <p>The shared service security configuration creates it for the sign-in chain.
 */
public class ProblemDetailSecurityHandler implements AuthenticationEntryPoint, AccessDeniedHandler {

    private final AuthenticationEntryPoint bearerEntryPoint = new BearerTokenAuthenticationEntryPoint();
    private final AccessDeniedHandler bearerDeniedHandler = new BearerTokenAccessDeniedHandler();
    // Writes ProblemDetail's extra properties as top-level fields, as in controller responses
    private final JacksonJsonHttpMessageConverter converter = new JacksonJsonHttpMessageConverter();

    @Override
    public void commence(HttpServletRequest request, HttpServletResponse response,
                         AuthenticationException authException) throws IOException, ServletException {
        bearerEntryPoint.commence(request, response, authException);
        write(request, response, "unauthorized", "A valid access token is required");
    }

    @Override
    public void handle(HttpServletRequest request, HttpServletResponse response,
                       AccessDeniedException accessDeniedException) throws IOException, ServletException {
        if (accessDeniedException instanceof CsrfException) {
            // The resource server exempts recognized bearer requests from CSRF.
            // Keep the normal authentication challenge for unauthenticated writes.
            commence(request, response, new InsufficientAuthenticationException("A bearer token is required"));
            return;
        }
        bearerDeniedHandler.handle(request, response, accessDeniedException);
        write(request, response, "forbidden", "The access token does not allow this request");
    }

    private void write(HttpServletRequest request, HttpServletResponse response, String type, String detail)
            throws IOException {
        // The bearer handlers choose the status: a malformed token request is a 400
        ProblemDetail problem = ProblemDetail.forStatus(response.getStatus());
        if (response.getStatus() == HttpStatus.UNAUTHORIZED.value()
                || response.getStatus() == HttpStatus.FORBIDDEN.value()) {
            problem.setType(URI.create("https://problems.osaan.fi/" + type));
            problem.setDetail(detail);
        }
        problem.setInstance(URI.create(request.getRequestURI()));
        problem.setProperty("timestamp", ZonedDateTime.now());
        converter.write(problem, MediaType.APPLICATION_PROBLEM_JSON, new ServletServerHttpResponse(response));
    }
}
