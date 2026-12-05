package com.github.miguelsombrero.osaan.core.config;

import com.github.miguelsombrero.osaan.core.security.LocalUserFilter;
import com.github.miguelsombrero.osaan.core.security.ProblemDetailSecurityHandler;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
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
        stateless(http).authorizeHttpRequests(auth -> auth.anyRequest().permitAll());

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
                    auth.requestMatchers("/actuator/**", "/swagger-ui/**", "/v3/api-docs/**").permitAll();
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

    private HttpSecurity stateless(HttpSecurity http) {
        return http
                .csrf(AbstractHttpConfigurer::disable)
                .httpBasic(AbstractHttpConfigurer::disable)
                .formLogin(AbstractHttpConfigurer::disable)
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS));
    }
}
