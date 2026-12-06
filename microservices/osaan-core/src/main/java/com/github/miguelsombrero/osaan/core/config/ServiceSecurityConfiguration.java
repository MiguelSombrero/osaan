package com.github.miguelsombrero.osaan.core.config;

import com.github.miguelsombrero.osaan.core.security.LocalUserFilter;
import com.github.miguelsombrero.osaan.core.security.ProblemDetailSecurityHandler;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.http.MediaType;
import org.springframework.security.access.hierarchicalroles.RoleHierarchy;
import org.springframework.security.access.hierarchicalroles.RoleHierarchyImpl;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.annotation.web.configurers.AuthorizeHttpRequestsConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.AnonymousAuthenticationFilter;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.web.cors.CorsUtils;

import java.util.Collection;
import java.util.List;
import java.util.Map;

@Configuration(proxyBeanMethods = false)
public class ServiceSecurityConfiguration {

    public record AccessRules(
            boolean localUser,
            Customizer<AuthorizeHttpRequestsConfigurer<HttpSecurity>.AuthorizationManagerRequestMatcherRegistry> routes) {
    }

    @Bean
    @ConditionalOnProperty(name = "app.auth.disabled", havingValue = "true")
    SecurityFilterChain developmentSecurityFilterChain(HttpSecurity http, Environment environment, AccessRules rules) {
        stateless(http)
                .csrf(csrf -> csrf.ignoringRequestMatchers(ServiceSecurityConfiguration::isDirectApiWrite))
                .authorizeHttpRequests(auth -> auth.anyRequest().permitAll());

        // Only services that need a user principal get a seeded identity during a local run.
        if (rules.localUser() && environment.matchesProfiles("local")) {
            http.addFilterBefore(new LocalUserFilter(), AnonymousAuthenticationFilter.class);
        }

        return http.build();
    }

    @Bean
    @ConditionalOnProperty(name = "app.auth.disabled", havingValue = "false", matchIfMissing = true)
    SecurityFilterChain productionSecurityFilterChain(
            HttpSecurity http, AccessRules rules, JwtAuthenticationConverter converter) {
        ProblemDetailSecurityHandler problems = new ProblemDetailSecurityHandler();
        stateless(http)
                .authorizeHttpRequests(auth -> {
                    // Only what kubelet and Prometheus read: the rest of the actuator needs a token
                    auth.requestMatchers("/actuator/health/**", "/actuator/prometheus",
                            "/swagger-ui/**", "/v3/api-docs/**").permitAll();
                    rules.routes().customize(auth);
                    auth.anyRequest().authenticated();
                })
                .exceptionHandling(exceptions -> exceptions
                        .authenticationEntryPoint(problems)
                        .accessDeniedHandler(problems))
                .oauth2ResourceServer(oauth2 -> oauth2
                        .authenticationEntryPoint(problems)
                        .accessDeniedHandler(problems)
                        .jwt(jwt -> jwt.jwtAuthenticationConverter(converter)));

        return http.build();
    }

    @Bean
    JwtAuthenticationConverter jwtAuthenticationConverter() {
        JwtAuthenticationConverter converter = new JwtAuthenticationConverter();
        converter.setJwtGrantedAuthoritiesConverter(jwt -> {
            Object realmAccess = jwt.getClaims().get("realm_access");
            if (!(realmAccess instanceof Map<?, ?> claims)
                    || !(claims.get("roles") instanceof Collection<?> roles)) {
                return List.of();
            }
            return roles.stream()
                    .filter(String.class::isInstance)
                    .<GrantedAuthority>map(role -> new SimpleGrantedAuthority("ROLE_" + role))
                    .toList();
        });
        return converter;
    }

    @Bean
    static RoleHierarchy roleHierarchy() {
        return RoleHierarchyImpl.withDefaultRolePrefix()
                .role("ADMIN").implies("MANAGER")
                .role("MANAGER").implies("USER")
                .build();
    }

    // In sign-in-off mode, ordinary API writes still work without a CSRF token.
    // These are non-simple browser requests, and a cross-origin request still requires CSRF protection.
    private static boolean isDirectApiWrite(HttpServletRequest request) {
        try {
            if (CorsUtils.isCorsRequest(request)) {
                return false;
            }
            return switch (request.getMethod()) {
                case "POST", "PATCH" -> request.getContentType() != null
                        && MediaType.APPLICATION_JSON.includes(MediaType.parseMediaType(request.getContentType()));
                case "DELETE" -> true;
                default -> false;
            };
        } catch (IllegalArgumentException ex) {
            // An unparseable origin or content type does not qualify for the API exception.
            return false;
        }
    }

    private HttpSecurity stateless(HttpSecurity http) {
        return http
                .csrf(csrf -> csrf.csrfTokenRepository(new CookieCsrfTokenRepository()))
                .httpBasic(AbstractHttpConfigurer::disable)
                .formLogin(AbstractHttpConfigurer::disable)
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS));
    }
}
