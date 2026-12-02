package com.github.miguelsombrero.osaan.employee_service.api.controller;

import com.github.miguelsombrero.osaan.core.exception.ResourceNotFoundException;
import com.github.miguelsombrero.osaan.employee_service.application.port.ManageEmployeesPort;
import com.github.miguelsombrero.osaan.employee_service.domain.entity.Employee;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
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

import static com.github.miguelsombrero.osaan.core.openapi.ExportedContract.matchesExport;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// The controller's responses, with real error handling, against the committed export
@SpringJUnitWebConfig(EmployeeMvcTestConfiguration.class)
class EmployeeContractTest {

    private static final String EXPORT = "openapi/public.json";
    private static final String EMPLOYEES = "/v1/employees";
    private static final String ONE = EMPLOYEES + "/{keycloakId}";
    private static final UUID EMPLOYEE_ID = UUID.fromString("6fd12577-a52a-47e2-8459-15c1f1216532");
    private static final Employee ADA =
            new Employee(EMPLOYEE_ID, "Ada", "Lovelace", "ada@example.com", "ada-subject");
    private static final String NEW_EMPLOYEE = """
            {"firstName":"Ada","lastName":"Lovelace","email":"ada@example.com","keycloakId":"ada-subject"}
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
    void successfulResponsesMatchTheExport() throws Exception {
        when(manageEmployeesPort.saveEmployee(any())).thenReturn(ADA);
        when(manageEmployeesPort.getEmployees(List.of(EMPLOYEE_ID))).thenReturn(List.of(ADA));
        when(manageEmployeesPort.getEmployeeByKeycloakId("ada-subject")).thenReturn(ADA);

        mockMvc.perform(post(EMPLOYEES).contentType(MediaType.APPLICATION_JSON).content(NEW_EMPLOYEE))
                .andExpect(status().isCreated())
                .andExpect(matchesExport(EXPORT, EMPLOYEES));
        mockMvc.perform(get(EMPLOYEES).param("employeeIds", EMPLOYEE_ID.toString()))
                .andExpect(status().isOk())
                .andExpect(matchesExport(EXPORT, EMPLOYEES));
        mockMvc.perform(get(ONE, "ada-subject"))
                .andExpect(status().isOk())
                .andExpect(matchesExport(EXPORT, ONE));
    }

    @Test
    void errorResponsesMatchTheExport() throws Exception {
        when(manageEmployeesPort.getEmployeeByKeycloakId("nobody"))
                .thenThrow(new ResourceNotFoundException("Employee not found"));
        when(manageEmployeesPort.getEmployeeByKeycloakId("ada-subject")).thenThrow(new IllegalStateException("boom"));

        mockMvc.perform(get(ONE, "nobody"))
                .andExpect(status().isNotFound())
                .andExpect(matchesExport(EXPORT, ONE));
        mockMvc.perform(get(ONE, "ada-subject"))
                .andExpect(status().isInternalServerError())
                .andExpect(matchesExport(EXPORT, ONE));
        mockMvc.perform(post(EMPLOYEES).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(matchesExport(EXPORT, EMPLOYEES));
        mockMvc.perform(get(EMPLOYEES))
                .andExpect(status().isBadRequest())
                .andExpect(matchesExport(EXPORT, EMPLOYEES));
    }
}
