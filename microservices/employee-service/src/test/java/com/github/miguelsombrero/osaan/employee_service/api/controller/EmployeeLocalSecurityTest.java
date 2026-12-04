package com.github.miguelsombrero.osaan.employee_service.api.controller;

import com.github.miguelsombrero.osaan.employee_service.application.port.ManageEmployeesPort;
import com.github.miguelsombrero.osaan.employee_service.domain.entity.Employee;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.junit.jupiter.web.SpringJUnitWebConfig;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.util.UUID;

import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// A local run with sign-in off: every request is let through, and a sent token is not read
@SpringJUnitWebConfig(EmployeeMvcTestConfiguration.class)
@ActiveProfiles("local")
@TestPropertySource(properties = "app.auth.disabled=true")
class EmployeeLocalSecurityTest {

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
    @ValueSource(booleans = {false, true})
    void requests_localProfile_needNoTokenAndIgnoreASentOne(boolean sendsBearer) throws Exception {
        when(manageEmployeesPort.getEmployeeByKeycloakId("someone"))
                .thenReturn(new Employee(UUID.randomUUID(), "Ada", "Lovelace", "ada@example.com", "someone"));
        MockHttpServletRequestBuilder request = get("/v1/employees/someone");
        if (sendsBearer) {
            request.header(HttpHeaders.AUTHORIZATION, "Bearer not-a-token");
        }

        mockMvc.perform(request).andExpect(status().isOk());

        verifyNoInteractions(jwtDecoder);
    }
}
