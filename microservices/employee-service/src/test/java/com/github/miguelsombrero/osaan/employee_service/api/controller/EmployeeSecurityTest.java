package com.github.miguelsombrero.osaan.employee_service.api.controller;

import com.github.miguelsombrero.osaan.employee_service.application.port.ManageEmployeesPort;
import com.github.miguelsombrero.osaan.employee_service.domain.entity.Employee;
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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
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
    void employeeLookup_userOrInheritedRole_isAllowed(String role) throws Exception {
        authenticateWithRole(role);
        Employee employee = new Employee(UUID.randomUUID(), "Ada", "Lovelace", "ada@example.com", "employee-subject");
        when(manageEmployeesPort.getEmployeeByKeycloakId("employee-subject")).thenReturn(employee);

        mockMvc.perform(get(EMPLOYEES + "/employee-subject").header(HttpHeaders.AUTHORIZATION, BEARER))
                .andExpect(status().isOk());
    }

    @ParameterizedTest
    @ValueSource(strings = {"MANAGER", "ADMIN"})
    void searchByName_managerOrAdmin_returnsMatchingDirectoryEntries(String role) throws Exception {
        authenticateWithRole(role);
        UUID id = UUID.fromString("6fd12577-a52a-47e2-8459-15c1f1216532");
        when(manageEmployeesPort.searchByName("Ada"))
                .thenReturn(List.of(new Employee(id, "Ada", "Lovelace", "ada@example.com", "private-subject")));

        mockMvc.perform(get(EMPLOYEES + "/by-name").param("name", " Ada ").header(HttpHeaders.AUTHORIZATION, BEARER))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(id.toString()))
                .andExpect(jsonPath("$[0].firstName").value("Ada"))
                .andExpect(jsonPath("$[0].lastName").value("Lovelace"))
                .andExpect(jsonPath("$[0].email").value("ada@example.com"))
                .andExpect(jsonPath("$[0].keycloakId").doesNotExist())
                .andExpect(matchesExport("openapi/public.json", EMPLOYEES + "/by-name"));
    }

    @Test
    void searchByName_user_isForbidden() throws Exception {
        authenticateWithRole("USER");

        mockMvc.perform(get(EMPLOYEES + "/by-name").param("name", "Ada").header(HttpHeaders.AUTHORIZATION, BEARER))
                .andExpect(status().isForbidden())
                .andExpect(matchesExport("openapi/public.json", EMPLOYEES + "/by-name"));

        verifyNoInteractions(manageEmployeesPort);
    }

    @Test
    void searchByName_blankName_isRejected() throws Exception {
        authenticateWithRole("MANAGER");

        mockMvc.perform(get(EMPLOYEES + "/by-name").param("name", "   ").header(HttpHeaders.AUTHORIZATION, BEARER))
                .andExpect(status().isBadRequest())
                .andExpect(matchesExport("openapi/public.json", EMPLOYEES + "/by-name"));

        verifyNoInteractions(manageEmployeesPort);
    }

    // Method, path, and the path as the exported contract names it
    @ParameterizedTest
    @CsvSource({
            "GET,  /v1/employees?employeeIds=6fd12577-a52a-47e2-8459-15c1f1216532, /v1/employees",
            "GET,  /v1/employees/employee-subject, /v1/employees/{keycloakId}",
            "POST, /v1/employees, /v1/employees"
    })
    void employeeEndpoints_withoutUserRole_return403(String method, String path, String contractPath)
            throws Exception {
        authenticateWithRole("OTHER");

        mockMvc.perform(request(HttpMethod.valueOf(method), path).header(HttpHeaders.AUTHORIZATION, BEARER))
                .andExpect(status().isForbidden())
                .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, containsString("insufficient_scope")))
                .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.type").value("https://problems.osaan.fi/forbidden"))
                .andExpect(jsonPath("$.status").value(403))
                .andExpect(matchesExport("openapi/public.json", contractPath));

        verifyNoInteractions(manageEmployeesPort);
    }

    @ParameterizedTest
    @CsvSource({
            "GET,  /v1/employees, /v1/employees",
            "GET,  /v1/employees/by-name?name=Ada, /v1/employees/by-name",
            "GET,  /v1/employees/employee-subject, /v1/employees/{keycloakId}",
            "POST, /v1/employees, /v1/employees"
    })
    void employeeEndpoints_withoutToken_return401(String method, String path, String contractPath) throws Exception {
        mockMvc.perform(request(HttpMethod.valueOf(method), path))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, startsWith("Bearer")))
                .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.type").value("https://problems.osaan.fi/unauthorized"))
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(matchesExport("openapi/public.json", contractPath));

        verifyNoInteractions(manageEmployeesPort);
    }

    @Test
    void employeeEndpoints_invalidToken_return401() throws Exception {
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
