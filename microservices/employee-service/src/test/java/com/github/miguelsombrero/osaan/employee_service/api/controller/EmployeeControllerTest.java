package com.github.miguelsombrero.osaan.employee_service.api.controller;

import com.github.miguelsombrero.osaan.core.exception.ResourceNotFoundException;
import com.github.miguelsombrero.osaan.employee_service.application.port.ManageEmployeesPort;
import com.github.miguelsombrero.osaan.employee_service.domain.entity.Employee;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.junit.jupiter.web.SpringJUnitWebConfig;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.util.List;
import java.util.UUID;

import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringJUnitWebConfig(EmployeeMvcTestConfiguration.class)
class EmployeeControllerTest {

    private static final String EMPLOYEES = "/v1/employees";
    private static final UUID ID = UUID.fromString("6fd12577-a52a-47e2-8459-15c1f1216532");
    private static final String KEYCLOAK_ID = "employee-subject";
    private static final Employee EMPLOYEE = new Employee(ID, "Ada", "Lovelace", "ada@example.com", KEYCLOAK_ID);
    private static final String VALID_BODY = """
            {"firstName":"Ada","lastName":"Lovelace","email":"ada@example.com","keycloakId":"employee-subject"}
            """;

    @MockitoBean
    private ManageEmployeesPort manageEmployeesPort;

    @MockitoBean
    private JwtDecoder jwtDecoder;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp(@Autowired WebApplicationContext context) {
        mockMvc = MockMvcBuilders.webAppContextSetup(context)
                .apply(springSecurity())
                .defaultRequest(get("/").with(jwt().authorities(new SimpleGrantedAuthority("ROLE_USER"))))
                .build();
    }

    @Test
    void createEmployeeReturnsCreatedEmployee() throws Exception {
        Employee newEmployee = new Employee(null, "Ada", "Lovelace", "ada@example.com", KEYCLOAK_ID);
        when(manageEmployeesPort.saveEmployee(newEmployee)).thenReturn(EMPLOYEE);

        mockMvc.perform(post(EMPLOYEES).contentType(MediaType.APPLICATION_JSON).content(VALID_BODY))
                .andExpect(status().isCreated())
                .andExpect(header().string(HttpHeaders.LOCATION, EMPLOYEES + "/" + KEYCLOAK_ID))
                .andExpect(jsonPath("$.id").value(ID.toString()))
                .andExpect(jsonPath("$.firstName").value("Ada"))
                .andExpect(jsonPath("$.lastName").value("Lovelace"))
                .andExpect(jsonPath("$.email").value("ada@example.com"))
                .andExpect(jsonPath("$.keycloakId").value(KEYCLOAK_ID));
    }

    @Test
    void createEmployeeAllowsOmittingKeycloakId() throws Exception {
        Employee newEmployee = new Employee(null, "Ada", "Lovelace", "ada@example.com", null);
        when(manageEmployeesPort.saveEmployee(newEmployee))
                .thenReturn(new Employee(ID, "Ada", "Lovelace", "ada@example.com", null));

        mockMvc.perform(post(EMPLOYEES).contentType(MediaType.APPLICATION_JSON).content("""
                        {"id":null,"firstName":"Ada","lastName":"Lovelace","email":"ada@example.com"}
                        """))
                .andExpect(status().isCreated())
                .andExpect(header().doesNotExist(HttpHeaders.LOCATION))
                .andExpect(jsonPath("$.id").value(ID.toString()));
    }

    @ParameterizedTest
    @ValueSource(strings = {
            """
            {"firstName":" ","lastName":"Lovelace","email":"ada@example.com"}
            """,
            """
            {"firstName":"Ada","lastName":" ","email":"ada@example.com"}
            """,
            """
            {"firstName":"Ada","lastName":"Lovelace","email":"invalid-email"}
            """,
            """
            {"firstName":"Ada","lastName":"Lovelace"}
            """,
            """
            {"firstName":"Ada","lastName":"Lovelace","email":" "}
            """,
            "{"
    })
    void createEmployeeRejectsInvalidBodyBeforeCallingService(String body) throws Exception {
        mockMvc.perform(post(EMPLOYEES).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(manageEmployeesPort);
    }

    @Test
    void createEmployeeReturnsInternalServerErrorOnServiceFailure() throws Exception {
        Employee newEmployee = new Employee(null, "Ada", "Lovelace", "ada@example.com", KEYCLOAK_ID);
        when(manageEmployeesPort.saveEmployee(newEmployee)).thenThrow(new IllegalStateException("Save failed"));

        mockMvc.perform(post(EMPLOYEES).contentType(MediaType.APPLICATION_JSON).content(VALID_BODY))
                .andExpect(status().isInternalServerError());
    }

    @Test
    void getEmployeesReturnsMatchingEmployeesForMultipleIds() throws Exception {
        UUID missingId = UUID.fromString("93fda6a4-6c62-498e-bd0c-21f3a534757d");
        when(manageEmployeesPort.getEmployees(List.of(ID, missingId))).thenReturn(List.of(EMPLOYEE));

        mockMvc.perform(get(EMPLOYEES).param("employeeIds", ID.toString(), missingId.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(ID.toString()))
                .andExpect(jsonPath("$[0].email").value("ada@example.com"));
    }

    @Test
    void getEmployeesRejectsMissingIds() throws Exception {
        mockMvc.perform(get(EMPLOYEES)).andExpect(status().isBadRequest());

        verifyNoInteractions(manageEmployeesPort);
    }

    @Test
    void getEmployeesRejectsMalformedIds() throws Exception {
        mockMvc.perform(get(EMPLOYEES).param("employeeIds", "not-a-uuid"))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(manageEmployeesPort);
    }

    @Test
    void getEmployeesReturnsInternalServerErrorOnServiceFailure() throws Exception {
        when(manageEmployeesPort.getEmployees(List.of(ID))).thenThrow(new IllegalStateException("Lookup failed"));

        mockMvc.perform(get(EMPLOYEES).param("employeeIds", ID.toString()))
                .andExpect(status().isInternalServerError());
    }

    @Test
    void getEmployeeLooksUpByKeycloakId() throws Exception {
        when(manageEmployeesPort.getEmployeeByKeycloakId(KEYCLOAK_ID)).thenReturn(EMPLOYEE);

        mockMvc.perform(get(EMPLOYEES + "/{keycloakId}", KEYCLOAK_ID))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(ID.toString()))
                .andExpect(jsonPath("$.keycloakId").value(KEYCLOAK_ID));
    }

    @Test
    void getEmployeeReturnsNotFoundForUnknownKeycloakId() throws Exception {
        when(manageEmployeesPort.getEmployeeByKeycloakId(KEYCLOAK_ID))
                .thenThrow(new ResourceNotFoundException("Employee not found"));

        mockMvc.perform(get(EMPLOYEES + "/{keycloakId}", KEYCLOAK_ID))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.detail").value("Employee not found"));
    }

    @Test
    void getEmployeeReturnsInternalServerErrorOnServiceFailure() throws Exception {
        when(manageEmployeesPort.getEmployeeByKeycloakId(KEYCLOAK_ID))
                .thenThrow(new IllegalStateException("Lookup failed"));

        mockMvc.perform(get(EMPLOYEES + "/{keycloakId}", KEYCLOAK_ID))
                .andExpect(status().isInternalServerError());
    }
}
