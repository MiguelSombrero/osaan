package com.github.miguelsombrero.osaan.project_service.infrastructure.client;

import com.github.miguelsombrero.osaan.core.exception.ServiceUnavailableException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class SkillCatalogClientTest {

    private static final UUID JAVA = UUID.fromString("10000000-0000-0000-0000-000000000001");
    private static final UUID GONE = UUID.fromString("10000000-0000-0000-0000-000000000009");
    private static final String LOOKUP = "http://skill-catalog-service/v1/skills/by-ids?ids=" + JAVA + "&ids=" + GONE;

    private final RestClient.Builder builder = RestClient.builder();
    private final MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
    private final SkillCatalogClient client = new SkillCatalogClient("http://skill-catalog-service", builder);

    @AfterEach
    void clearAuthentication() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void names_signedInCaller_relaysTheirTokenAndLeavesOutUnknownIds() {
        SecurityContextHolder.getContext().setAuthentication(new JwtAuthenticationToken(
                Jwt.withTokenValue("manager-token").header("alg", "RS256").subject("manager").build()));
        server.expect(requestTo(LOOKUP))
                .andExpect(header(HttpHeaders.AUTHORIZATION, "Bearer manager-token"))
                .andRespond(withSuccess("""
                        {"skills": [{"id": "%s", "name": "Java"}], "page": 0, "size": 100, "last": true}
                        """.formatted(JAVA), MediaType.APPLICATION_JSON));

        assertThat(client.names(List.of(JAVA, GONE))).isEqualTo(Map.of(JAVA, "Java"));
        server.verify();
    }

    // A 4xx too: a refusal is no answer about which skills exist
    @ParameterizedTest
    @EnumSource(value = HttpStatus.class, names = {"BAD_GATEWAY", "NOT_FOUND", "FORBIDDEN"})
    void names_catalogRefusing_isUnavailable(HttpStatus refusal) {
        server.expect(requestTo(LOOKUP)).andRespond(withStatus(refusal));

        assertThatThrownBy(() -> client.names(List.of(JAVA, GONE))).isInstanceOf(ServiceUnavailableException.class);
    }

    // Each would read as "these skills are deleted" and remove demands
    @ParameterizedTest
    @ValueSource(strings = {"", "{}", "{\"skills\": [], \"last\": false}", "not json"})
    void names_incompleteAnswer_isUnavailable(String body) {
        server.expect(requestTo(LOOKUP)).andRespond(withSuccess(body, MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> client.names(List.of(JAVA, GONE))).isInstanceOf(ServiceUnavailableException.class);
    }
}
