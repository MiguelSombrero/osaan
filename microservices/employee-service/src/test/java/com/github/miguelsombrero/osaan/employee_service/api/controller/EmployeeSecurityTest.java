package com.github.miguelsombrero.osaan.employee_service.api.controller;

import com.github.miguelsombrero.osaan.employee_service.application.port.ManageEmployeesPort;
import com.github.miguelsombrero.osaan.employee_service.domain.entity.Employee;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.MediaType;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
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
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringJUnitWebConfig(EmployeeMvcTestConfiguration.class)
class EmployeeSecurityTest {

    private static final String EMPLOYEES = "/v1/employees";
    private static final String BEARER = "Bearer employee-token";

    @MockitoBean
    private ManageEmployeesPort manageEmployeesPort;

    @MockitoBean
    private JwtDecoder jwtDecoder;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp(@Autowired WebApplicationContext context) {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    @ParameterizedTest
    @ValueSource(strings = {"USER", "MANAGER", "ADMIN"})
    void employeeLookupAllowsUserAndInheritedRoles(String role) throws Exception {
        authenticateWithRole(role);
        Employee employee = new Employee(UUID.randomUUID(), "Ada", "Lovelace", "ada@example.com", "employee-subject");
        when(manageEmployeesPort.getEmployeeByKeycloakId("employee-subject")).thenReturn(employee);

        mockMvc.perform(get(EMPLOYEES + "/employee-subject").header(HttpHeaders.AUTHORIZATION, BEARER))
                .andExpect(status().isOk());
    }

    @ParameterizedTest
    @ValueSource(strings = {EMPLOYEES + "?employeeIds=6fd12577-a52a-47e2-8459-15c1f1216532", EMPLOYEES + "/employee-subject"})
    void employeeReadsRejectAuthenticatedCallerWithoutUserRole(String path) throws Exception {
        authenticateWithRole("OTHER");

        mockMvc.perform(get(path).header(HttpHeaders.AUTHORIZATION, BEARER))
                .andExpect(status().isForbidden())
                .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, containsString("insufficient_scope")))
                .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.type").value("https://problems.osaan.fi/forbidden"))
                .andExpect(jsonPath("$.status").value(403))
                .andExpect(matchesExport("openapi/public.json", path.contains("?") ? EMPLOYEES : EMPLOYEES + "/{keycloakId}"));

        verifyNoInteractions(manageEmployeesPort);
    }

    @Test
    void createEmployeeRejectsAuthenticatedCallerWithoutUserRole() throws Exception {
        authenticateWithRole("OTHER");

        mockMvc.perform(post(EMPLOYEES).header(HttpHeaders.AUTHORIZATION, BEARER))
                .andExpect(status().isForbidden())
                .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, containsString("insufficient_scope")))
                .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.type").value("https://problems.osaan.fi/forbidden"))
                .andExpect(jsonPath("$.status").value(403))
                .andExpect(matchesExport("openapi/public.json", EMPLOYEES));

        verifyNoInteractions(manageEmployeesPort);
    }

    @Test
    void employeeEndpointsRequireAuthentication() throws Exception {
        mockMvc.perform(post(EMPLOYEES))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, startsWith("Bearer")))
                .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.type").value("https://problems.osaan.fi/unauthorized"))
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(matchesExport("openapi/public.json", EMPLOYEES));
        mockMvc.perform(get(EMPLOYEES))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, startsWith("Bearer")))
                .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.type").value("https://problems.osaan.fi/unauthorized"))
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(matchesExport("openapi/public.json", EMPLOYEES));
        mockMvc.perform(get(EMPLOYEES + "/employee-subject"))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, startsWith("Bearer")))
                .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.type").value("https://problems.osaan.fi/unauthorized"))
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(matchesExport("openapi/public.json", EMPLOYEES + "/{keycloakId}"));

        verifyNoInteractions(manageEmployeesPort);
    }

    @Test
    void employeeEndpointsRejectAnInvalidToken() throws Exception {
        when(jwtDecoder.decode("employee-token")).thenThrow(new BadJwtException("not valid"));

        mockMvc.perform(get(EMPLOYEES + "/employee-subject").header(HttpHeaders.AUTHORIZATION, BEARER))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, containsString("invalid_token")))
                .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.type").value("https://problems.osaan.fi/unauthorized"))
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(matchesExport("openapi/public.json", EMPLOYEES + "/{keycloakId}"));

        verifyNoInteractions(manageEmployeesPort);
    }

    private void authenticateWithRole(String role) {
        Jwt jwt = Jwt.withTokenValue("employee-token")
                .header("alg", "RS256")
                .subject("employee-subject")
                .claim("realm_access", Map.of("roles", List.of(role)))
                .build();
        when(jwtDecoder.decode(jwt.getTokenValue())).thenReturn(jwt);
    }
}
