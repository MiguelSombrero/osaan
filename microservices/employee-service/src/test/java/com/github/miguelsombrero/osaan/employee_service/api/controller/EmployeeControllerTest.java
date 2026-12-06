package com.github.miguelsombrero.osaan.employee_service.api.controller;

import com.github.miguelsombrero.osaan.core.exception.ResourceNotFoundException;
import com.github.miguelsombrero.osaan.employee_service.application.port.ManageEmployeesPort;
import com.github.miguelsombrero.osaan.employee_service.domain.entity.Employee;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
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
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringJUnitWebConfig(EmployeeMvcTestConfiguration.class)
class EmployeeControllerTest {

    private static final String EXPORT = "openapi/public.json";
    private static final String EMPLOYEES = "/v1/employees";
    private static final String ONE = EMPLOYEES + "/{keycloakId}";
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
        Jwt token = Jwt.withTokenValue("controller-token")
                .header("alg", "RS256")
                .subject(KEYCLOAK_ID)
                .claim("realm_access", Map.of("roles", List.of("USER")))
                .build();
        when(jwtDecoder.decode(token.getTokenValue())).thenReturn(token);

        mockMvc = MockMvcBuilders.webAppContextSetup(context)
                .apply(springSecurity())
                .defaultRequest(get("/").header(HttpHeaders.AUTHORIZATION, "Bearer " + token.getTokenValue()))
                .build();
    }

    @Test
    void createEmployee_returns201WithTheCreatedEmployee() throws Exception {
        Employee newEmployee = new Employee(null, "Ada", "Lovelace", "ada@example.com", KEYCLOAK_ID);
        when(manageEmployeesPort.saveEmployee(newEmployee)).thenReturn(EMPLOYEE);

        mockMvc.perform(post(EMPLOYEES).contentType(MediaType.APPLICATION_JSON).content(VALID_BODY))
                .andExpect(status().isCreated())
                .andExpect(matchesExport(EXPORT, EMPLOYEES))
                .andExpect(header().string(HttpHeaders.LOCATION, EMPLOYEES + "/" + KEYCLOAK_ID))
                .andExpect(jsonPath("$.id").value(ID.toString()))
                .andExpect(jsonPath("$.firstName").value("Ada"))
                .andExpect(jsonPath("$.lastName").value("Lovelace"))
                .andExpect(jsonPath("$.email").value("ada@example.com"))
                .andExpect(jsonPath("$.keycloakId").value(KEYCLOAK_ID));
    }

    @Test
    void createEmployee_emailInUse_returns409() throws Exception {
        when(manageEmployeesPort.saveEmployee(any())).thenThrow(new DuplicateKeyException("employees_email_key"));

        mockMvc.perform(post(EMPLOYEES).contentType(MediaType.APPLICATION_JSON).content(VALID_BODY))
                .andExpect(status().isConflict())
                .andExpect(matchesExport(EXPORT, EMPLOYEES));
    }

    @Test
    void createEmployee_withoutKeycloakId_returns201() throws Exception {
        Employee newEmployee = new Employee(null, "Ada", "Lovelace", "ada@example.com", null);
        when(manageEmployeesPort.saveEmployee(newEmployee))
                .thenReturn(new Employee(ID, "Ada", "Lovelace", "ada@example.com", null));

        mockMvc.perform(post(EMPLOYEES).contentType(MediaType.APPLICATION_JSON).content("""
                        {"id":null,"firstName":"Ada","lastName":"Lovelace","email":"ada@example.com"}
                        """))
                .andExpect(status().isCreated())
                .andExpect(matchesExport(EXPORT, EMPLOYEES))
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
    void createEmployee_invalidBody_returns400BeforeCallingService(String body) throws Exception {
        mockMvc.perform(post(EMPLOYEES).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest())
                .andExpect(matchesExport(EXPORT, EMPLOYEES));

        verifyNoInteractions(manageEmployeesPort);
    }

    @Test
    void getEmployees_severalIds_returnsTheMatchingEmployees() throws Exception {
        UUID missingId = UUID.fromString("93fda6a4-6c62-498e-bd0c-21f3a534757d");
        when(manageEmployeesPort.getEmployees(List.of(ID, missingId))).thenReturn(List.of(EMPLOYEE));

        mockMvc.perform(get(EMPLOYEES).param("employeeIds", ID.toString(), missingId.toString()))
                .andExpect(status().isOk())
                .andExpect(matchesExport(EXPORT, EMPLOYEES))
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(ID.toString()))
                .andExpect(jsonPath("$[0].email").value("ada@example.com"));
    }

    @Test
    void getEmployees_missingIds_returns400() throws Exception {
        mockMvc.perform(get(EMPLOYEES))
                .andExpect(status().isBadRequest())
                .andExpect(matchesExport(EXPORT, EMPLOYEES));

        verifyNoInteractions(manageEmployeesPort);
    }

    @Test
    void getEmployees_malformedIds_returns400() throws Exception {
        mockMvc.perform(get(EMPLOYEES).param("employeeIds", "not-a-uuid"))
                .andExpect(status().isBadRequest())
                .andExpect(matchesExport(EXPORT, EMPLOYEES));

        verifyNoInteractions(manageEmployeesPort);
    }

    @Test
    void getEmployee_looksUpByKeycloakId() throws Exception {
        when(manageEmployeesPort.getEmployeeByKeycloakId(KEYCLOAK_ID)).thenReturn(EMPLOYEE);

        mockMvc.perform(get(ONE, KEYCLOAK_ID))
                .andExpect(status().isOk())
                .andExpect(matchesExport(EXPORT, ONE))
                .andExpect(jsonPath("$.id").value(ID.toString()))
                .andExpect(jsonPath("$.keycloakId").value(KEYCLOAK_ID));
    }

    @Test
    void getEmployee_unknownKeycloakId_returns404() throws Exception {
        when(manageEmployeesPort.getEmployeeByKeycloakId(KEYCLOAK_ID))
                .thenThrow(new ResourceNotFoundException("Employee not found"));

        mockMvc.perform(get(ONE, KEYCLOAK_ID))
                .andExpect(status().isNotFound())
                .andExpect(matchesExport(EXPORT, ONE))
                .andExpect(jsonPath("$.detail").value("Employee not found"));
    }

    @Test
    void getEmployee_serviceFails_returns500() throws Exception {
        when(manageEmployeesPort.getEmployeeByKeycloakId(KEYCLOAK_ID)).thenThrow(new IllegalStateException("boom"));

        mockMvc.perform(get(ONE, KEYCLOAK_ID))
                .andExpect(status().isInternalServerError())
                .andExpect(matchesExport(EXPORT, ONE));
    }
}
