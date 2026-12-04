package com.github.miguelsombrero.osaan.core.security;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.nio.file.Path;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;

class LocalUserFilterTest {

    private static final Path COMPOSE_REALM = Path.of("..", "..", "keycloak", "realms", "osaan-realm.json");

    @AfterEach
    void clearContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void doFilter_signsTheRequestInAsMikkoOfTheComposeRealm() throws Exception {
        AtomicReference<JwtAuthenticationToken> seen = new AtomicReference<>();

        new LocalUserFilter().doFilter(new MockHttpServletRequest(), new MockHttpServletResponse(),
                (request, response) -> seen.set(
                        (JwtAuthenticationToken) SecurityContextHolder.getContext().getAuthentication()));

        JsonNode mikko = mikkoOfTheComposeRealm();
        assertThat(seen.get().isAuthenticated()).isTrue();
        assertThat(seen.get().getToken().getSubject()).isEqualTo(mikko.get("id").asString());
        assertThat(seen.get().getToken().getClaimAsString("given_name")).isEqualTo(mikko.get("firstName").asString());
        assertThat(seen.get().getToken().getClaimAsString("family_name")).isEqualTo(mikko.get("lastName").asString());
        assertThat(seen.get().getToken().getClaimAsString("email")).isEqualTo(mikko.get("email").asString());
        assertThat(seen.get().getAuthorities()).extracting(Object::toString)
                .containsExactlyInAnyOrderElementsOf(mikko.get("realmRoles").valueStream()
                        .map(role -> "ROLE_" + role.asString())
                        .toList());
    }

    private static JsonNode mikkoOfTheComposeRealm() {
        return JsonMapper.builder().build().readTree(COMPOSE_REALM.toFile()).get("users").valueStream()
                .filter(user -> user.get("username").asString().equals("mikko"))
                .findFirst()
                .orElseThrow();
    }
}
