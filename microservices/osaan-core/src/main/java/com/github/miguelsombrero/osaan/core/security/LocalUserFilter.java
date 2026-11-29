package com.github.miguelsombrero.osaan.core.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

/**
 * Signs every request in as the seeded user mikko, for a local run with sign-in off. The token
 * is made up here and never validated; its claims are those the Compose Keycloak realm gives
 * mikko, so data belongs to the same user in both local modes.
 *
 * <p>Not a bean: a service adds it to its sign-in-off security chain only under the
 * {@code local} profile.
 */
public class LocalUserFilter extends OncePerRequestFilter {

    private static final Jwt MIKKO = Jwt.withTokenValue("local-user-without-sign-in")
            .header("alg", "none")
            .subject("a1b2c3d4-0002-4000-a000-000000000002")
            .claim("given_name", "Mikko")
            .claim("family_name", "Virtanen")
            .claim("email", "mikko.virtanen@example.com")
            .build();

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(new JwtAuthenticationToken(
                MIKKO, AuthorityUtils.createAuthorityList("ROLE_MANAGER", "ROLE_USER")));
        SecurityContextHolder.setContext(context);
        filterChain.doFilter(request, response);
    }
}
