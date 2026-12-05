package com.github.miguelsombrero.osaan.core.config;

import org.junit.jupiter.api.Test;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;

import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class ServiceSecurityConfigurationTest {

    private final ServiceSecurityConfiguration configuration = new ServiceSecurityConfiguration();

    @Test
    void jwtConverter_nullRealmAccess_returnsEmptyAuthorities() {
        Jwt jwt = buildJwt(Map.of());

        List<String> roles = extractRoles(configuration.jwtAuthenticationConverter(), jwt);

        assertThat(roles).isEmpty();
    }

    @Test
    void jwtConverter_rolesIsNotACollection_returnsEmptyAuthorities() {
        Jwt jwt = buildJwt(Map.of("realm_access", Map.of("roles", "not-a-list")));

        List<String> roles = extractRoles(configuration.jwtAuthenticationConverter(), jwt);

        assertThat(roles).isEmpty();
    }

    @Test
    void jwtConverter_invalidRealmAccess_returnsEmptyAuthorities() {
        Jwt jwt = buildJwt(Map.of("realm_access", "not-a-map"));

        assertThat(extractRoles(configuration.jwtAuthenticationConverter(), jwt)).isEmpty();
    }

    @Test
    void jwtConverter_mixedRoleList_convertsOnlyRoleNames() {
        Jwt jwt = buildJwt(Map.of("realm_access", Map.of("roles", Arrays.asList("ADMIN", null, 123, "USER"))));

        assertThat(extractRoles(configuration.jwtAuthenticationConverter(), jwt))
                .containsExactlyInAnyOrder("ROLE_ADMIN", "ROLE_USER");
    }

    @Test
    void roleHierarchy_adminImpliesManagerAndUser() {
        assertThat(ServiceSecurityConfiguration.roleHierarchy()
                .getReachableGrantedAuthorities(AuthorityUtils.createAuthorityList("ROLE_ADMIN")))
                .extracting(GrantedAuthority::getAuthority)
                .containsExactlyInAnyOrder("ROLE_ADMIN", "ROLE_MANAGER", "ROLE_USER");
    }

    private static Jwt buildJwt(Map<String, Object> claims) {
        return Jwt.withTokenValue("mock-token")
                .header("alg", "RS256")
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(3600))
                .claims(c -> c.putAll(claims))
                .build();
    }

    private static List<String> extractRoles(JwtAuthenticationConverter converter, Jwt jwt) {
        // Filter out non-role authorities (e.g. FactorGrantedAuthority added by Spring Security 6.5+)
        return converter.convert(jwt).getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .filter(a -> a.startsWith("ROLE_"))
                .toList();
    }

}
