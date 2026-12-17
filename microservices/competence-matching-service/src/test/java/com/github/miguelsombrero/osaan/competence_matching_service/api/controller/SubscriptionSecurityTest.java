package com.github.miguelsombrero.osaan.competence_matching_service.api.controller;

import com.github.miguelsombrero.osaan.competence_matching_service.application.model.SubscriptionDetail;
import com.github.miguelsombrero.osaan.competence_matching_service.application.port.ManageSubscriptionsPort;
import com.github.miguelsombrero.osaan.competence_matching_service.domain.entity.Subscription;
import com.github.miguelsombrero.osaan.competence_matching_service.domain.entity.SubscriptionCondition;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.MediaType;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.junit.jupiter.web.SpringJUnitWebConfig;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static com.github.miguelsombrero.osaan.core.openapi.ExportedContract.matchesExport;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.startsWith;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringJUnitWebConfig(SubscriptionMvcTestConfiguration.class)
class SubscriptionSecurityTest {

    private static final String SUBSCRIPTIONS = "/v1/subscriptions";
    private static final String ID_TEXT = "c4a6f97b-2d51-49c7-8a7e-5f2d9a1e34b8";
    private static final String ONE = SUBSCRIPTIONS + "/" + ID_TEXT;
    private static final UUID ID = UUID.fromString(ID_TEXT);
    private static final String BEARER = "Bearer subscription-token";
    private static final String SUBJECT = "subscription-subject";
    private static final String EMAIL = "subscriber@example.com";
    private static final UUID SKILL_ID = UUID.fromString("e8b2d4f6-1a3c-4d5e-9f70-2c4a6b8d0e12");

    @MockitoBean
    private ManageSubscriptionsPort manageSubscriptionsPort;

    @MockitoBean
    private JwtDecoder jwtDecoder;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp(@Autowired WebApplicationContext context) {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    @ParameterizedTest
    @ValueSource(strings = {"MANAGER", "ADMIN"})
    void listSubscriptions_managerOrAdmin_isAllowed(String role) throws Exception {
        authenticateWithRole(role);

        mockMvc.perform(get(SUBSCRIPTIONS).header(HttpHeaders.AUTHORIZATION, BEARER))
                .andExpect(status().isOk());
    }

    @ParameterizedTest
    @ValueSource(strings = {"MANAGER", "ADMIN"})
    void createSubscription_managerOrAdmin_isAllowed(String role) throws Exception {
        authenticateWithRole(role);
        when(manageSubscriptionsPort.createSubscription(SUBJECT, EMAIL, List.of(new SubscriptionCondition(SKILL_ID, 3))))
                .thenReturn(new SubscriptionDetail(
                        new Subscription(ID, SUBJECT, EMAIL, List.of(new SubscriptionCondition(SKILL_ID, 3)), Instant.EPOCH),
                        List.of(new SubscriptionDetail.Condition(SKILL_ID, "Java", 3))));

        mockMvc.perform(post(SUBSCRIPTIONS).header(HttpHeaders.AUTHORIZATION, BEARER)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"conditions\":[{\"skillId\":\"" + SKILL_ID + "\",\"minRating\":3}]}"))
                .andExpect(status().isCreated())
                .andExpect(matchesExport("openapi/subscriptions.json", SUBSCRIPTIONS));
    }

    @ParameterizedTest
    @CsvSource({
            "USER, GET, " + SUBSCRIPTIONS, "OTHER, GET, " + SUBSCRIPTIONS,
            "USER, POST, " + SUBSCRIPTIONS, "OTHER, POST, " + SUBSCRIPTIONS,
            "USER, DELETE, " + ONE, "OTHER, DELETE, " + ONE
    })
    void subscriptions_withoutManagerRole_return403(String role, String method, String path) throws Exception {
        authenticateWithRole(role);

        mockMvc.perform(request(HttpMethod.valueOf(method), path).header(HttpHeaders.AUTHORIZATION, BEARER))
                .andExpect(status().isForbidden())
                .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, containsString("insufficient_scope")))
                .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.type").value("https://problems.osaan.fi/forbidden"))
                .andExpect(jsonPath("$.status").value(403))
                .andExpect(matchesExport("openapi/subscriptions.json", template(path)));

        verifyNoInteractions(manageSubscriptionsPort);
    }

    @ParameterizedTest
    @ValueSource(strings = {"GET " + SUBSCRIPTIONS, "POST " + SUBSCRIPTIONS, "DELETE " + ONE})
    void subscriptions_withoutToken_return401(String endpoint) throws Exception {
        String[] parts = endpoint.split(" ");

        mockMvc.perform(request(HttpMethod.valueOf(parts[0]), parts[1]))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, startsWith("Bearer")))
                .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.type").value("https://problems.osaan.fi/unauthorized"))
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(matchesExport("openapi/subscriptions.json", template(parts[1])))
                .andExpect(result -> assertThat(result.getRequest().getSession(false)).isNull());

        verifyNoInteractions(manageSubscriptionsPort);
    }

    @Test
    void subscriptions_invalidToken_return401() throws Exception {
        when(jwtDecoder.decode("subscription-token")).thenThrow(new BadJwtException("not valid"));

        mockMvc.perform(get(SUBSCRIPTIONS).header(HttpHeaders.AUTHORIZATION, BEARER))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, containsString("invalid_token")))
                .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.type").value("https://problems.osaan.fi/unauthorized"))
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(matchesExport("openapi/subscriptions.json", SUBSCRIPTIONS));

        verifyNoInteractions(manageSubscriptionsPort);
    }

    @Test
    void subscriptions_belongToTheTokensSubject() throws Exception {
        authenticateWithRole("MANAGER");

        mockMvc.perform(get(SUBSCRIPTIONS).header(HttpHeaders.AUTHORIZATION, BEARER))
                .andExpect(status().isOk());
        mockMvc.perform(delete(ONE).header(HttpHeaders.AUTHORIZATION, BEARER))
                .andExpect(status().isNoContent());

        verify(manageSubscriptionsPort).getSubscriptions(SUBJECT, EMAIL);
        verify(manageSubscriptionsPort).deleteSubscription(SUBJECT, ID);
    }

    // No handler is registered for these here, so 404 means security let the request through
    @ParameterizedTest
    @ValueSource(strings = {
            "/actuator/health", "/actuator/health/readiness", "/actuator/prometheus",
            "/v3/api-docs", "/swagger-ui/index.html"})
    void probesMetricsAndApiDocs_withoutToken_areServed(String path) throws Exception {
        mockMvc.perform(get(path)).andExpect(status().isNotFound());
    }

    @ParameterizedTest
    @ValueSource(strings = {"/actuator", "/actuator/heapdump", "/actuator/env", "/actuator/loggers"})
    void otherActuatorPaths_withoutToken_return401(String path) throws Exception {
        mockMvc.perform(get(path)).andExpect(status().isUnauthorized());
    }

    @Test
    void otherPaths_withoutToken_return401() throws Exception {
        mockMvc.perform(get("/anything-else")).andExpect(status().isUnauthorized());
    }

    private static String template(String path) {
        return path.equals(ONE) ? SUBSCRIPTIONS + "/{id}" : path;
    }

    private void authenticateWithRole(String role) {
        Jwt jwt = Jwt.withTokenValue("subscription-token")
                .header("alg", "RS256")
                .subject(SUBJECT)
                .claim("email", EMAIL)
                .claim("realm_access", Map.of("roles", List.of(role)))
                .build();
        when(jwtDecoder.decode(jwt.getTokenValue())).thenReturn(jwt);
    }
}
