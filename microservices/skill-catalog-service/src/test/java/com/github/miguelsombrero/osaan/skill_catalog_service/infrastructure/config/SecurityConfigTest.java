package com.github.miguelsombrero.osaan.skill_catalog_service.infrastructure.config;

import org.junit.jupiter.api.Test;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class SecurityConfigTest {

    private final SecurityConfig securityConfig = new SecurityConfig();

    @Test
    void jwtConverter_nullRealmAccess_returnsEmptyAuthorities() {
        Jwt jwt = buildJwt(Map.of());

        List<String> roles = extractRoles(securityConfig.jwtAuthenticationConverter(), jwt);

        assertThat(roles).isEmpty();
    }

    @Test
    void jwtConverter_rolesIsNotACollection_returnsEmptyAuthorities() {
        Jwt jwt = buildJwt(Map.of("realm_access", Map.of("roles", "not-a-list")));

        List<String> roles = extractRoles(securityConfig.jwtAuthenticationConverter(), jwt);

        assertThat(roles).isEmpty();
    }

    @Test
    void jwtConverter_emptyRolesList_returnsEmptyAuthorities() {
        Jwt jwt = buildJwt(Map.of("realm_access", Map.of("roles", List.of())));

        List<String> roles = extractRoles(securityConfig.jwtAuthenticationConverter(), jwt);

        assertThat(roles).isEmpty();
    }

    private static Jwt buildJwt(Map<String, Object> claims) {
        return Jwt.withTokenValue("mock-token")
                .header("alg", "RS256")
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(3600))
                .claims(c -> c.putAll(claims))
                .build();
    }

    @SuppressWarnings("unchecked")
    private static List<String> extractRoles(JwtAuthenticationConverter converter, Jwt jwt) {
        Collection<GrantedAuthority> all = (Collection<GrantedAuthority>) converter.convert(jwt).getAuthorities();
        // Filter out non-role authorities (e.g. FactorGrantedAuthority added by Spring Security 6.5+)
        return all.stream()
                .map(GrantedAuthority::getAuthority)
                .filter(a -> a.startsWith("ROLE_"))
                .toList();
    }

}
