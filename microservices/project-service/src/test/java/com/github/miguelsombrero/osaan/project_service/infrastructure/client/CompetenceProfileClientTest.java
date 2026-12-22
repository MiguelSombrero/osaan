package com.github.miguelsombrero.osaan.project_service.infrastructure.client;

import com.github.miguelsombrero.osaan.core.exception.ServiceUnavailableException;
import com.github.miguelsombrero.osaan.project_service.domain.RequiredCompetence;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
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

class CompetenceProfileClientTest {

    private static final UUID JAVA = UUID.fromString("10000000-0000-0000-0000-000000000001");
    private static final UUID PYTHON = UUID.fromString("10000000-0000-0000-0000-000000000002");
    private static final UUID ANN = UUID.fromString("20000000-0000-0000-0000-000000000001");
    private static final List<RequiredCompetence> REQUIRED =
            List.of(new RequiredCompetence(JAVA, 4), new RequiredCompetence(PYTHON, 2));
    private static final String HOLDERS = "http://competence-profile-service/v1/competences/holders?condition="
            + JAVA + ":4&condition=" + PYTHON + ":2";

    private final RestClient.Builder builder = RestClient.builder();
    private final MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
    private final CompetenceProfileClient client =
            new CompetenceProfileClient("http://competence-profile-service", builder);

    @AfterEach
    void clearAuthentication() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void holders_signedInCaller_relaysTheirTokenAndReadsTheRatings() {
        SecurityContextHolder.getContext().setAuthentication(new JwtAuthenticationToken(
                Jwt.withTokenValue("manager-token").header("alg", "RS256").subject("manager").build()));
        server.expect(requestTo(HOLDERS))
                .andExpect(header(HttpHeaders.AUTHORIZATION, "Bearer manager-token"))
                .andRespond(withSuccess("""
                        [{"employeeId": "%s", "ratings": [{"skillId": "%s", "rating": 5}]}]
                        """.formatted(ANN, JAVA), MediaType.APPLICATION_JSON));

        assertThat(client.holders(REQUIRED)).isEqualTo(Map.of(ANN, Map.of(JAVA, 5)));
        server.verify();
    }

    // An empty list is an answer; no answer must not look like one
    @ParameterizedTest
    @ValueSource(strings = {"BAD_GATEWAY", "no body"})
    void holders_noAnswer_isUnavailable(String failure) {
        server.expect(requestTo(HOLDERS)).andRespond(failure.equals("no body")
                ? withSuccess("", MediaType.APPLICATION_JSON)
                : withStatus(HttpStatus.valueOf(failure)));

        assertThatThrownBy(() -> client.holders(REQUIRED)).isInstanceOf(ServiceUnavailableException.class);
    }
}
