package com.github.miguelsombrero.osaan.competence_profile_service.api.controller;

import com.github.miguelsombrero.osaan.competence_profile_service.application.port.ManageOwnProfilePort;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.ReadCompetencesPort;
import com.github.miguelsombrero.osaan.core.security.AuthenticatedUser;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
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

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static com.github.miguelsombrero.osaan.core.openapi.ExportedContract.matchesExport;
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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringJUnitWebConfig(CompetenceMvcTestConfiguration.class)
class CompetenceSecurityTest {

    private static final String COMPETENCES = "/v1/competences";
    private static final String ONE = COMPETENCES + "/6fd12577-a52a-47e2-8459-15c1f1216532";
    private static final String HISTORY = COMPETENCES + "/employees/6fd12577-a52a-47e2-8459-15c1f1216532/history";
    private static final String COLLEAGUE = COMPETENCES + "/employees/6fd12577-a52a-47e2-8459-15c1f1216532";
    private static final String BEARER = "Bearer competence-token";

    @MockitoBean
    private ManageOwnProfilePort ownProfile;

    @MockitoBean
    private ReadCompetencesPort competences;

    @MockitoBean
    private JwtDecoder jwtDecoder;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp(@Autowired WebApplicationContext context) {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    @ParameterizedTest
    @ValueSource(strings = {"MANAGER", "ADMIN"})
    void search_managerOrAdmin_isAllowed(String role) throws Exception {
        authenticateWithRole(role);

        mockMvc.perform(get(COMPETENCES + "/search").param("condition", "bbbbbbbb-0000-0000-0000-000000000001:3")
                        .header(HttpHeaders.AUTHORIZATION, BEARER))
                .andExpect(status().isOk());
    }

    @ParameterizedTest
    @ValueSource(strings = {"/search", "/employees", "/holders"})
    void managerReads_withoutManagerRole_return403(String route) throws Exception {
        authenticateWithRole("USER");

        mockMvc.perform(get(COMPETENCES + route).header(HttpHeaders.AUTHORIZATION, BEARER))
                .andExpect(status().isForbidden())
                .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(matchesExport("openapi/competence-profile.json", COMPETENCES + route));

        verifyNoInteractions(ownProfile, competences);
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "GET " + COMPETENCES,
            "GET " + COMPETENCES + "/search",
            "GET " + COMPETENCES + "/employees",
            "GET " + COMPETENCES + "/holders",
            "GET " + HISTORY,
            "GET " + COLLEAGUE,
            "POST " + COMPETENCES,
            "PATCH " + ONE,
            "DELETE " + ONE
    })
    void competences_withoutUserRole_return403(String endpoint) throws Exception {
        authenticateWithRole("OTHER");
        String[] parts = endpoint.split(" ");

        mockMvc.perform(request(HttpMethod.valueOf(parts[0]), parts[1]).header(HttpHeaders.AUTHORIZATION, BEARER))
                .andExpect(status().isForbidden())
                .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, containsString("insufficient_scope")))
                .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.type").value("https://problems.osaan.fi/forbidden"))
                .andExpect(jsonPath("$.status").value(403))
                .andExpect(matchesExport("openapi/competence-profile.json", template(parts[1])));

        verifyNoInteractions(ownProfile, competences);
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "GET " + COMPETENCES,
            "GET " + COMPETENCES + "/search",
            "GET " + COMPETENCES + "/employees",
            "GET " + COMPETENCES + "/holders",
            "GET " + HISTORY,
            "GET " + COLLEAGUE,
            "POST " + COMPETENCES,
            "PATCH " + ONE,
            "DELETE " + ONE
    })
    void competences_withoutToken_return401(String endpoint) throws Exception {
        String[] parts = endpoint.split(" ");

        mockMvc.perform(request(HttpMethod.valueOf(parts[0]), parts[1]))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, startsWith("Bearer")))
                .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.type").value("https://problems.osaan.fi/unauthorized"))
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(matchesExport("openapi/competence-profile.json", template(parts[1])));

        verifyNoInteractions(ownProfile, competences);
    }

    @Test
    void competences_invalidToken_return401() throws Exception {
        when(jwtDecoder.decode("competence-token")).thenThrow(new BadJwtException("not valid"));

        mockMvc.perform(get(COMPETENCES).header(HttpHeaders.AUTHORIZATION, BEARER))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, containsString("invalid_token")))
                .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.type").value("https://problems.osaan.fi/unauthorized"))
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(matchesExport("openapi/competence-profile.json", COMPETENCES));

        verifyNoInteractions(ownProfile, competences);
    }

    @Test
    void userRequests_useTheTokensSubject() throws Exception {
        authenticateWithRole("USER");

        mockMvc.perform(get(COMPETENCES).header(HttpHeaders.AUTHORIZATION, BEARER))
                .andExpect(status().isOk());
        mockMvc.perform(delete(ONE).header(HttpHeaders.AUTHORIZATION, BEARER))
                .andExpect(status().isNoContent());

        AuthenticatedUser caller = new AuthenticatedUser("competence-subject", null, null, null);
        verify(ownProfile).getProfile(caller);
        verify(ownProfile).deleteCompetence(caller, UUID.fromString("6fd12577-a52a-47e2-8459-15c1f1216532"));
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
        if (path.equals(HISTORY)) {
            return COMPETENCES + "/employees/{employeeId}/history";
        }
        if (path.equals(COLLEAGUE)) {
            return COMPETENCES + "/employees/{employeeId}";
        }
        return path.equals(ONE) ? COMPETENCES + "/{id}" : path;
    }

    private void authenticateWithRole(String role) {
        Jwt jwt = Jwt.withTokenValue("competence-token")
                .header("alg", "RS256")
                .subject("competence-subject")
                .claim("realm_access", Map.of("roles", List.of(role)))
                .build();
        when(jwtDecoder.decode(jwt.getTokenValue())).thenReturn(jwt);
    }
}
