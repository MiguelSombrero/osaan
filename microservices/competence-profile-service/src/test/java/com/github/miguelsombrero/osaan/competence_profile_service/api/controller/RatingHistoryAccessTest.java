package com.github.miguelsombrero.osaan.competence_profile_service.api.controller;

import com.github.miguelsombrero.osaan.competence_profile_service.application.model.Employee;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.CompetenceDirectoryPort;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.ManageOwnProfilePort;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.RatingChange;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.repository.CompetenceRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.FilterType;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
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
import java.util.Optional;
import java.util.UUID;

import static com.github.miguelsombrero.osaan.core.openapi.ExportedContract.matchesExport;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// Who reads a history is decided behind the controller, so this slice has the real read service
@SpringJUnitWebConfig(RatingHistoryAccessTest.WithReadService.class)
class RatingHistoryAccessTest {

    @Configuration(proxyBeanMethods = false)
    @Import(CompetenceMvcTestConfiguration.class)
    @ComponentScan(basePackages = "com.github.miguelsombrero.osaan.competence_profile_service.application.service", useDefaultFilters = false,
            includeFilters = @ComponentScan.Filter(type = FilterType.REGEX, pattern = ".*\\.CompetenceReadService"))
    static class WithReadService {
    }

    private static final String HISTORY = "/v1/competences/employees/{employeeId}/history";
    private static final String BEARER = "Bearer history-token";
    private static final UUID OWNER_ID = UUID.fromString("aaaaaaaa-0000-0000-0000-000000000001");
    private static final UUID COMPETENCE_ID = UUID.fromString("cccccccc-0000-0000-0000-000000000001");

    @MockitoBean
    private ManageOwnProfilePort ownProfile;

    @MockitoBean
    private CompetenceRepository repository;

    @MockitoBean
    private CompetenceDirectoryPort directory;

    @MockitoBean
    private JwtDecoder jwtDecoder;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp(@Autowired WebApplicationContext context) {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    @Test
    void history_owner_readsIt() throws Exception {
        authenticate("owner", "USER");
        when(directory.getEmployeeByKeycloakId("owner")).thenReturn(Optional.of(employee(OWNER_ID)));
        stored();

        expectHistory();
    }

    @ParameterizedTest
    @ValueSource(strings = {"MANAGER", "ADMIN"})
    void history_managerOrAdmin_readsAnyEmployees(String role) throws Exception {
        authenticate("boss", role);
        stored();

        expectHistory();
    }

    @Test
    void history_otherPlainUser_returns403() throws Exception {
        authenticate("other", "USER");
        when(directory.getEmployeeByKeycloakId("other")).thenReturn(Optional.of(employee(UUID.randomUUID())));

        expectForbidden();
    }

    @Test
    void history_plainUserWithoutAnEmployee_returns403() throws Exception {
        authenticate("new", "USER");
        when(directory.getEmployeeByKeycloakId("new")).thenReturn(Optional.empty());

        expectForbidden();
    }

    @Test
    void history_withoutToken_returns401() throws Exception {
        mockMvc.perform(get(HISTORY, OWNER_ID))
                .andExpect(status().isUnauthorized())
                .andExpect(matchesExport("openapi/competence-profile.json", HISTORY));

        verifyNoInteractions(repository);
    }

    private void expectHistory() throws Exception {
        mockMvc.perform(get(HISTORY, OWNER_ID).header(HttpHeaders.AUTHORIZATION, BEARER))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].competenceId").value(COMPETENCE_ID.toString()))
                .andExpect(jsonPath("$[0].ratings[0].rating").value(2))
                .andExpect(jsonPath("$[0].ratings[0].ratedAt").value((Object) null))
                .andExpect(jsonPath("$[0].ratings[1].ratedAt").value("2026-03-01T10:00:00Z"))
                .andExpect(matchesExport("openapi/competence-profile.json", HISTORY));
    }

    private void expectForbidden() throws Exception {
        mockMvc.perform(get(HISTORY, OWNER_ID).header(HttpHeaders.AUTHORIZATION, BEARER))
                .andExpect(status().isForbidden())
                .andExpect(matchesExport("openapi/competence-profile.json", HISTORY));

        verifyNoInteractions(repository);
    }

    private void stored() {
        when(repository.findRatingChanges(OWNER_ID)).thenReturn(List.of(
                new RatingChange(COMPETENCE_ID, 2, null),
                new RatingChange(COMPETENCE_ID, 4, Instant.parse("2026-03-01T10:00:00Z"))));
    }

    private static Employee employee(UUID id) {
        Employee employee = new Employee();
        employee.setId(id);
        return employee;
    }

    private void authenticate(String subject, String role) {
        Jwt jwt = Jwt.withTokenValue("history-token")
                .header("alg", "RS256")
                .subject(subject)
                .claim("realm_access", Map.of("roles", List.of(role)))
                .build();
        when(jwtDecoder.decode(jwt.getTokenValue())).thenReturn(jwt);
    }
}
