package com.github.miguelsombrero.osaan.project_service.infrastructure.client;

import com.github.miguelsombrero.osaan.core.exception.ServiceUnavailableException;
import com.github.miguelsombrero.osaan.project_service.application.Person;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.startsWith;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class EmployeeServiceClientTest {

    private static final String LOOKUP = "http://employee-service/v1/employees?employeeIds=";

    private final RestClient.Builder builder = RestClient.builder();
    private final MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
    private final EmployeeServiceClient client = new EmployeeServiceClient("http://employee-service", builder);

    @AfterEach
    void clearAuthentication() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void find_moreThanAHundredDistinctIds_asksInBatchesOfAHundred() {
        List<UUID> ids = IntStream.range(0, 250).mapToObj(i -> UUID.randomUUID()).toList();
        List<UUID> withRepeats = new ArrayList<>(ids);
        withRepeats.addAll(ids.subList(0, 30));
        List<Integer> idsPerRequest = new ArrayList<>();
        for (int request = 0; request < 3; request++) {
            server.expect(requestTo(startsWith(LOOKUP)))
                    .andExpect(method(HttpMethod.GET))
                    .andExpect(sent -> idsPerRequest.add(sent.getURI().getQuery().split("&").length))
                    .andRespond(withSuccess("[]", MediaType.APPLICATION_JSON));
        }

        client.find(withRepeats);

        assertThat(idsPerRequest).containsExactly(100, 100, 50);
        server.verify();
    }

    @Test
    void find_exactlyAHundredIds_asksOnce() {
        server.expect(requestTo(startsWith(LOOKUP))).andRespond(withSuccess("[]", MediaType.APPLICATION_JSON));

        client.find(IntStream.range(0, 100).mapToObj(i -> UUID.randomUUID()).toList());

        server.verify();
    }

    @Test
    void find_answeredIds_leavesOutThoseNoEmployeeHas() {
        UUID known = UUID.randomUUID();
        server.expect(requestTo(startsWith(LOOKUP)))
                .andRespond(withSuccess("""
                        [{"id": "%s", "firstName": "Jari", "lastName": "Mäkinen", "email": "jari@example.com", "keycloakId": "k"}]
                        """.formatted(known), MediaType.APPLICATION_JSON));

        assertThat(client.find(List.of(known, UUID.randomUUID()))).containsExactly(new Person(known, "Jari", "Mäkinen"));
    }

    @Test
    void find_signedInCaller_relaysTheirToken() {
        SecurityContextHolder.getContext().setAuthentication(new JwtAuthenticationToken(
                Jwt.withTokenValue("manager-token").header("alg", "RS256").subject("manager").build()));
        server.expect(requestTo(startsWith(LOOKUP)))
                .andExpect(header(HttpHeaders.AUTHORIZATION, "Bearer manager-token"))
                .andRespond(withSuccess("[]", MediaType.APPLICATION_JSON));

        client.find(List.of(UUID.randomUUID()));

        server.verify();
    }

    @Test
    void find_employeeServiceFailing_isUnavailableNotEmpty() {
        server.expect(requestTo(startsWith(LOOKUP))).andRespond(withStatus(HttpStatus.BAD_GATEWAY));

        assertThatThrownBy(() -> client.find(List.of(UUID.randomUUID()))).isInstanceOf(ServiceUnavailableException.class);
    }
}
